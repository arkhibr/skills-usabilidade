// Servidor local (somente 127.0.0.1): serve a tela de parametrização e leva o andamento da esteira por SSE.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {validatePedido} from './pedido.mjs';
import {createRun, readRun, updateEstado, listRuns, duplicateRun} from './runs.mjs';
import {runPipeline} from './pipeline.mjs';
import {writePortal as writePortalPadrao, corpoMetodologia} from './portal.mjs';

const publico = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const ESTATICOS = {'/': ['index.html', 'text/html; charset=utf-8'], '/app.js': ['app.js', 'text/javascript; charset=utf-8'], '/app.css': ['app.css', 'text/css; charset=utf-8']};
const LIMITE_CORPO = 1024 * 1024;

const json = (res, status, corpo) => { res.writeHead(status, {'content-type': 'application/json; charset=utf-8'}); res.end(JSON.stringify(corpo)); };
function lerCorpo(req) {
  return new Promise((resolve, reject) => {
    let total = 0; const partes = [];
    req.on('data', c => { total += c.length; if (total > LIMITE_CORPO) { reject(new Error('Corpo grande demais.')); req.destroy(); } else partes.push(c); });
    req.on('end', () => { try { resolve(partes.length ? JSON.parse(Buffer.concat(partes).toString('utf8')) : {}); } catch { reject(new Error('JSON inválido.')); } });
    req.on('error', reject);
  });
}

export async function startServer({outRoot, skillDir, port = 0, claudeBin, pipeline = runPipeline, writePortal}) {
  try { fs.mkdirSync(outRoot, {recursive: true}); fs.accessSync(outRoot, fs.constants.W_OK); }
  catch (error) { throw new Error(`Pasta de saída sem permissão de escrita: ${outRoot} (${error.code ?? error.message})`); }
  // Execução que ficou em andamento quando o app anterior caiu não vai terminar sozinha.
  for (const r of listRuns(outRoot)) if (r.status === 'em-execucao') updateEstado(outRoot, r.id, {status: 'bloqueada', etapa: null, bloqueios: ['Execução interrompida: o aplicativo foi encerrado durante a execução.']});

  // O portal da pasta acompanha a versão do app, não só o fim de uma execução.
  (writePortal ?? writePortalPadrao)(outRoot);

  let atual = null; const historico = new Map(); const ouvintes = new Map();
  const ouvintesDe = id => ouvintes.get(id) ?? ouvintes.set(id, new Set()).get(id);
  const registrar = (id, evento) => {
    (historico.get(id) ?? historico.set(id, []).get(id)).push(evento);
    for (const res of ouvintesDe(id)) { res.write(`data: ${JSON.stringify(evento)}\n\n`); if (evento.tipo === 'fim') res.end(); }
  };
  const historicoDe = id => {
    if (historico.has(id)) return historico.get(id);
    const arquivo = path.join(outRoot, id, 'log', 'eventos.jsonl');
    return fs.existsSync(arquivo) ? fs.readFileSync(arquivo, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
  };

  function executar(id) {
    const ac = new AbortController(); atual = {id, ac};
    updateEstado(outRoot, id, {status: 'em-execucao', iniciadoEm: new Date().toISOString()});
    const fim = (async () => {
      try { await pipeline({outRoot, id, skillDir, emit: e => registrar(id, e), signal: ac.signal, claudeBin, writePortal}); }
      catch (error) { if (!ac.signal.aborted) updateEstado(outRoot, id, {status: 'bloqueada', etapa: null, bloqueios: [`Falha inesperada: ${error.message}`]}); }
      const estado = readRun(outRoot, id).estado;
      if (ac.signal.aborted && estado.status === 'em-execucao') updateEstado(outRoot, id, {status: 'cancelada', etapa: null});
      if (!historicoDe(id).some(e => e.tipo === 'fim')) registrar(id, {tipo: 'fim', status: readRun(outRoot, id).estado.status});
      atual = null;
    })();
    return fim;
  }

  async function rotear(req, res) {
    const url = new URL(req.url, 'http://localhost'); const rota = url.pathname; const m = rota.match(/^\/api\/execucoes\/([^/]+)(?:\/(executar|cancelar|duplicar|eventos|login-concluido))?$/);
    if (req.method === 'GET' && ESTATICOS[rota]) {
      const [arq, tipo] = ESTATICOS[rota]; let corpo = fs.readFileSync(path.join(publico, arq));
      if (rota === '/') corpo = corpo.toString('utf8').replace('<!--METODOLOGIA-->', () => corpoMetodologia());
      res.writeHead(200, {'content-type': tipo, 'cache-control': 'no-store'}); return res.end(corpo);
    }
    if (req.method === 'GET' && rota === '/api/config') return json(res, 200, {outRoot});
    if (rota === '/api/execucoes') {
      if (req.method === 'GET') return json(res, 200, listRuns(outRoot));
      if (req.method === 'POST') {
        const r = validatePedido(await lerCorpo(req));
        if (!r.ok) return json(res, 400, {errors: r.errors});
        return json(res, 201, {id: createRun(outRoot, r.pedido).id});
      }
    }
    if (m) {
      const [, id, acao] = m; let run;
      try { run = readRun(outRoot, id); } catch { return json(res, 404, {error: 'Execução não encontrada.'}); }
      if (req.method === 'GET' && !acao) return json(res, 200, run);
      if (req.method === 'GET' && acao === 'eventos') {
        res.writeHead(200, {'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive'});
        const antigos = historicoDe(id); for (const e of antigos) res.write(`data: ${JSON.stringify(e)}\n\n`);
        if (antigos.some(e => e.tipo === 'fim')) return res.end();
        ouvintesDe(id).add(res); res.on('close', () => ouvintesDe(id).delete(res)); return;
      }
      if (req.method === 'POST' && acao === 'executar') {
        if (atual || run.estado.status !== 'criada') return json(res, 409, {error: atual ? 'Já existe uma execução em andamento.' : 'Esta execução já foi usada. Duplique os parâmetros para executar de novo.'});
        executar(id); return json(res, 202, {id});
      }
      if (req.method === 'POST' && acao === 'cancelar') {
        if (atual?.id !== id) return json(res, 409, {error: 'Esta execução não está em andamento.'});
        atual.ac.abort(); return json(res, 202, {id});
      }
      if (req.method === 'POST' && acao === 'login-concluido') {
        if (atual?.id !== id) return json(res, 409, {error: 'Esta execução não está em andamento.'});
        const {perfil} = await lerCorpo(req);
        if (!run.pedido.perfis?.includes(perfil)) return json(res, 400, {error: 'Perfil não declarado no pedido.'});
        fs.writeFileSync(path.join(outRoot, id, `login-${perfil}.pronto`), ''); return json(res, 202, {id, perfil});
      }
      if (req.method === 'POST' && acao === 'duplicar') return json(res, 201, {id: duplicateRun(outRoot, id).id});
    }
    json(res, 404, {error: 'Rota não encontrada.'});
  }

  const server = http.createServer(async (req, res) => {
    // Recusa Host estranho: impede que uma página qualquer, por DNS rebinding, use o app com o navegador do usuário.
    const porta = server.address().port;
    if (![`127.0.0.1:${porta}`, `localhost:${porta}`].includes(req.headers.host)) { res.writeHead(403); return res.end('Host não permitido.'); }
    // CSRF: uma página de outro site alcança 127.0.0.1 com POST simples (text/plain, sem preflight). Só aceitamos a nossa origem e JSON.
    if (req.method !== 'GET') {
      const origem = req.headers.origin;
      if (origem !== undefined && ![`http://127.0.0.1:${porta}`, `http://localhost:${porta}`].includes(origem)) { res.writeHead(403); return res.end('Origem não permitida.'); }
      if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) { res.writeHead(415); return res.end('Use content-type application/json.'); }
    }
    try { await rotear(req, res); }
    catch (error) { if (!res.headersSent) json(res, 400, {error: error.message}); else res.end(); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    async close() {
      atual?.ac.abort();
      for (const set of ouvintes.values()) for (const res of set) res.end();
      server.closeAllConnections?.();
      await new Promise(resolve => server.close(resolve));
    }
  };
}
