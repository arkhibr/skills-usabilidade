import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {runPipeline} from '../pipeline.mjs';
import {createRun, readRun} from '../runs.mjs';
import {tmp, skillDir, pedidoBase} from './fixtures.mjs';

const ok = dados => ({ok: true, bloqueios: [], ...(dados ? {dados} : {})});
const falha = (msg, dados) => ({ok: false, bloqueios: [msg], ...(dados ? {dados} : {})});
function montar(over = {}) {
  const outRoot = tmp('app-pipe-'); const {id, dir} = createRun(outRoot, {...pedidoBase, urlBase: 'http://x'});
  const chamadas = []; const eventos = []; let portais = 0;
  const steps = {
    checkEnvironment: async () => { chamadas.push('ambiente'); return ok(); },
    explore: async () => { chamadas.push('explora'); return ok({pulada: true}); },
    recon: async () => { chamadas.push('recon'); return ok(); },
    loginProfiles: async () => { chamadas.push('login'); return ok(); },
    collect: async () => { chamadas.push('coleta'); fs.mkdirSync(path.join(dir, 'coleta'), {recursive: true}); fs.writeFileSync(path.join(dir, 'coleta', 'audit.json'), '{}'); return ok({avaliadas: 2, parciais: 0, falhas: 0}); },
    locate: async () => { chamadas.push('localizacao'); return ok({pulada: true}); },
    parecer: async (ctx, erro) => { chamadas.push(erro ? `parecer:${erro}` : 'parecer'); return ok(); },
    finalizeRun: async () => { chamadas.push('final'); fs.mkdirSync(path.join(dir, 'final'), {recursive: true}); fs.writeFileSync(path.join(dir, 'final', 'report.html'), '<html>r</html>'); return ok(); },
    ...over
  };
  return {outRoot, id, dir, chamadas, eventos, steps, portal: () => { portais++; }, portais: () => portais,
    run: (extra = {}) => runPipeline({outRoot, id, skillDir, steps, writePortal: () => { portais++; }, emit: e => eventos.push(e), ...extra})};
}

test('pipeline: caminho feliz conclui, copia o relatório para index.html e regenera o portal', async () => {
  const m = montar(); const estado = await m.run();
  assert.equal(estado.status, 'concluida');
  assert.deepEqual(m.chamadas, ['ambiente', 'login', 'explora', 'recon', 'coleta', 'localizacao', 'parecer', 'final']);
  assert.equal(fs.readFileSync(path.join(m.dir, 'index.html'), 'utf8'), '<html>r</html>');
  assert.equal(m.portais(), 1); assert.equal(estado.contagens.avaliadas, 2);
  const etapas = m.eventos.filter(e => e.tipo === 'etapa' && e.status === 'iniciada').map(e => e.etapa);
  assert.deepEqual(etapas, ['ambiente', 'login', 'exploracao', 'reconhecimento', 'coleta', 'localizacao', 'parecer', 'finalizacao', 'portal']);
  assert.equal(m.eventos.at(-1).tipo, 'fim'); assert.equal(m.eventos.at(-1).status, 'concluida');
});
test('pipeline: falha no reconhecimento bloqueia e não chama a coleta', async () => {
  const m = montar({recon: async () => falha('sem targets')}); const estado = await m.run();
  assert.equal(estado.status, 'bloqueada'); assert.ok(!m.chamadas.includes('coleta')); assert.deepEqual(estado.bloqueios, ['sem targets']);
  assert.equal(m.portais(), 1);
});
test('pipeline: coleta parcial conclui sem bloqueios e registra as contagens', async () => {
  const m = montar(); m.steps.collect = async () => ok({avaliadas: 1, parciais: 1, falhas: 0});
  const estado = await m.run(); assert.equal(estado.status, 'concluida'); assert.deepEqual(estado.bloqueios, []); assert.equal(estado.contagens.parciais, 1);
});
test('pipeline: primeira recusa na finalização chama parecer de novo com a mensagem e segue', async () => {
  let n = 0; const m = montar();
  const real = m.steps.finalizeRun; m.steps.finalizeRun = async (c) => (n++ === 0 ? falha('item 2 sem observed', {recusa: true}) : real(c));
  const estado = await m.run(); assert.equal(estado.status, 'concluida');
  assert.deepEqual(m.chamadas.filter(c => c.startsWith('parecer')), ['parecer', 'parecer:item 2 sem observed']);
});
test('pipeline: duas recusas bloqueiam, preservam a coleta e não criam index.html', async () => {
  const m = montar({finalizeRun: async () => falha('recusado', {recusa: true})}); const estado = await m.run();
  assert.equal(estado.status, 'bloqueada'); assert.ok(fs.existsSync(path.join(m.dir, 'coleta', 'audit.json'))); assert.ok(!fs.existsSync(path.join(m.dir, 'index.html')));
});
test('pipeline: falha na localização não bloqueia e vira aviso', async () => {
  const m = montar({locate: async () => falha('AZDO_TOKEN ausente')}); const estado = await m.run();
  assert.equal(estado.status, 'concluida'); assert.deepEqual(estado.avisos, ['AZDO_TOKEN ausente']);
});
test('pipeline: exceção em uma etapa bloqueia com a mensagem do erro', async () => {
  const m = montar({collect: async () => { throw new Error('explodiu'); }}); const estado = await m.run();
  assert.equal(estado.status, 'bloqueada'); assert.match(estado.bloqueios[0], /explodiu/);
});
test('pipeline: abortar durante o login marca cancelada e entrega o sinal à etapa', async () => {
  let recebido = null;
  const m = montar({loginProfiles: (ctx) => new Promise(resolve => { recebido = ctx.signal; ctx.signal.addEventListener('abort', () => resolve(falha('abortado')), {once: true}); })});
  const ac = new AbortController(); setTimeout(() => ac.abort(), 50);
  const estado = await m.run({signal: ac.signal});
  assert.equal(estado.status, 'cancelada'); assert.ok(recebido === ac.signal); assert.ok(!m.chamadas.includes('coleta'));
});
test('pipeline: grava os eventos em log/eventos.jsonl para quem reconecta', async () => {
  const m = montar(); await m.run();
  const linhas = fs.readFileSync(path.join(m.dir, 'log', 'eventos.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(linhas.at(-1).tipo, 'fim'); assert.equal(readRun(m.outRoot, m.id).estado.status, 'concluida');
});
test('pipeline: ao concluir, estado.etapa volta a null e o estado devolvido é o gravado', async () => {
  const m = montar(); const estado = await m.run();
  assert.equal(estado.etapa, null); assert.equal(readRun(m.outRoot, m.id).estado.etapa, null); assert.equal(readRun(m.outRoot, m.id).estado.status, 'concluida');
});

test('pipeline: o clone do código do cliente é apagado ao fim, concluída ou bloqueada', async () => {
  for (const [nome, falhar] of [['concluida', false], ['bloqueada', true]]) {
    const m = montar({locate: async () => { fs.mkdirSync(path.join(m.dir, 'codigo')); fs.writeFileSync(path.join(m.dir, 'codigo', 'x.js'), 'segredo'); return ok(); }});
    if (falhar) m.steps.parecer = async () => falha('sem parecer');
    const estado = await m.run(); assert.equal(estado.status, nome); assert.ok(!fs.existsSync(path.join(m.dir, 'codigo')), nome);
  }
});

test('pipeline: o mapa de navegação é copiado para final/ quando existe', async () => {
  const m = montar(); fs.writeFileSync(path.join(m.dir, 'mapa-navegacao.md'), '# Mapa');
  await m.run(); assert.equal(fs.readFileSync(path.join(m.dir, 'final', 'mapa-navegacao.md'), 'utf8'), '# Mapa');
});
