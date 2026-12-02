// Uma função por etapa da esteira. Todas devolvem {ok, bloqueios, dados?} e nunca simulam resultado.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {runNode as realRunNode, runClaude as realRunClaude, runCommand} from './proc.mjs';
import {reconPrompt, parecerPrompt} from './prompts.mjs';
import {reconTargets, repositorioValido, telasDoMapa} from './pedido.mjs';
import {mapaParaMarkdown} from './explorar.mjs';
import {readJSON, writeJSON, validateTargets, loadDS} from '../scripts/core.mjs';

const appDir = path.dirname(fileURLToPath(import.meta.url));
const SESSAO_VALIDA_MS = 12 * 3600 * 1000;
export const sessoesPadrao = () => path.join(os.homedir(), 'sessoes-avaliacao');
const ok = dados => ({ok: true, bloqueios: [], ...(dados ? {dados} : {})});
const bloqueio = (...mensagens) => ({ok: false, bloqueios: mensagens});
const ultimaLinha = texto => texto.trim().split('\n').filter(Boolean).at(-1) ?? 'sem mensagem';
const onLine = ctx => (linha, stream) => ctx.emit?.({tipo: 'log', linha, stream});
const node = ctx => ctx.runNode ?? realRunNode;
const claude = ctx => ctx.runClaude ?? realRunClaude;
const sessoes = ctx => ctx.sessoesDir ?? sessoesPadrao();
const p = ctx => ({
  targets: path.join(ctx.runDir, 'targets.json'), ds: path.join(ctx.runDir, 'design-system.audit.json'), recon: path.join(ctx.runDir, 'reconhecimento'),
  coleta: path.join(ctx.runDir, 'coleta'), codigo: path.join(ctx.runDir, 'codigo'), candidatos: path.join(ctx.runDir, 'candidatos.json'),
  mapa: path.join(ctx.runDir, 'mapa-navegacao.json'), mapaMd: path.join(ctx.runDir, 'mapa-navegacao.md'),
  parecer: path.join(ctx.runDir, 'parecer.json'), rubrica: path.join(ctx.runDir, 'rubrica-mensagens.json'), locs: path.join(ctx.runDir, 'localizacoes.json'), final: path.join(ctx.runDir, 'final')
});
const existentes = (...caminhos) => caminhos.filter(c => c && fs.existsSync(c));
const resolverPerfilCliente = ctx => {
  const x = ctx.pedido.perfilCliente; if (!x) return null;
  return [path.resolve(x), path.resolve(ctx.outRoot, x)].find(c => fs.existsSync(c)) ?? path.resolve(x);
};
const chamarClaude = (ctx, nome, prompt, addDirs, readOnlyDirs = []) => claude(ctx)({prompt, cwd: ctx.runDir, addDirs, readOnlyDirs, logFile: path.join(ctx.runDir, 'log', `${nome}.log`), onLine: onLine(ctx), signal: ctx.signal, bin: ctx.claudeBin});
const gravadoDepois = (arquivo, desde) => fs.existsSync(arquivo) && fs.statSync(arquivo).mtimeMs >= desde;

export async function checkEnvironment(ctx) {
  const falhas = []; const {pedido} = ctx;
  if (Number(process.versions.node.split('.')[0]) < 24) falhas.push(`Node.js 24 ou superior é necessário (versão atual ${process.versions.node}).`);
  if (pedido.alvo === 'somente-codigo') falhas.push('O alvo somente-codigo ainda não é suportado pela esteira: a coleta exige telas.');
  const navegador = process.env.AUDIT_BROWSER_EXECUTABLE ?? chromium.executablePath();
  if (!fs.existsSync(navegador)) falhas.push('Chromium não encontrado. Rode: node app/instalar.mjs');
  const perfilCliente = resolverPerfilCliente(ctx);
  if (perfilCliente && !fs.existsSync(path.join(perfilCliente, 'perfil.json'))) falhas.push(`A pasta do perfil do cliente precisa conter perfil.json: ${perfilCliente}`);
  try { fs.accessSync(ctx.outRoot, fs.constants.W_OK); } catch { falhas.push(`Pasta de saída sem permissão de escrita: ${ctx.outRoot}`); }
  if (pedido.urlBase) {
    try { await fetch(pedido.urlBase, {method: 'HEAD', signal: AbortSignal.timeout(10000)}); }
    catch (error) { falhas.push(`Endereço base inacessível (urlBase ${pedido.urlBase}): ${error.cause?.code ?? error.message}`); }
  }
  try {
    const r = await chamarClaude(ctx, 'ambiente-claude', 'Responda apenas: ok.', [ctx.runDir]);
    if (r.code !== 0) falhas.push('O claude retornou erro ao responder. Confirme o login com /login no Claude Code.');
  } catch (error) { falhas.push(error.message); }
  return falhas.length ? bloqueio(...falhas) : ok();
}

// Segue os redirecionamentos (www para sem www, http para https) e devolve o endereço onde a página realmente fica.
export async function resolverUrlFinal(url, signal) {
  for (const method of ['HEAD', 'GET']) {
    try {
      const r = await fetch(url, {method, redirect: 'follow', signal: AbortSignal.any([AbortSignal.timeout(10000), ...(signal ? [signal] : [])])});
      if (r.status !== 405) return r.url;
    } catch { /* tenta o próximo método */ }
  }
  return null;
}

// Exploração do site pela navegação: menus, submenus e links em largura, com profundidade e máximo de telas do pedido.
export async function explore(ctx) {
  const {pedido} = ctx; if (!pedido.explorar) return ok({pulada: true});
  const f = p(ctx);
  const sementes = String(pedido.telas ?? '').split(/[\s,;]+/).filter(t => t.startsWith('/') || /^https?:\/\//.test(t)).map(t => new URL(t, pedido.urlBase).href);
  const sessao = pedido.perfis?.length ? path.join(sessoes(ctx), `${pedido.perfis[0]}.json`) : null;
  const args = ['--url', pedido.urlBase, '--out', f.mapa, '--profundidade', String(pedido.profundidade), '--max', String(pedido.maxTelas),
    ...(sessao ? ['--storage', sessao] : []), ...sementes.flatMap(s => ['--semente', s])];
  const r = await node(ctx)(path.join(appDir, 'explorar.mjs'), args, {onLine: onLine(ctx), signal: ctx.signal});
  if (r.code !== 0) return bloqueio(`Exploração falhou: ${ultimaLinha(r.stderr)}`);
  const mapa = readJSON(f.mapa);
  if (!mapa.telas?.length) return bloqueio('A exploração não encontrou nenhuma tela. Confira o endereço base e o login.');
  // idTela é o id que a tela terá no targets.json, para o Claude e o relatório usarem o mesmo nome.
  const idPorUrl = new Map(telasDoMapa(mapa).map(t => [t.url, t.id])); for (const n of mapa.telas) n.idTela = idPorUrl.get(n.url); writeJSON(f.mapa, mapa);
  const md = mapaParaMarkdown(mapa); fs.writeFileSync(f.mapaMd, md);
  for (const linha of md.split('\n')) if (linha.trim()) ctx.emit?.({tipo: 'log', linha});
  return ok({telas: mapa.telas.length, limitado: mapa.limitado, pulados: mapa.pulados.length});
}

export async function recon(ctx) {
  const f = p(ctx); const {pedido} = ctx;
  const alvos = path.join(ctx.runDir, 'reconhecimento-targets.json');
  // Com perfis logados, a página de login é para onde as telas protegidas redirecionam: só vale o redirecionamento de origem (www, https), que mantém o caminho.
  const finalValido = async url => {
    const final = await resolverUrlFinal(url, ctx.signal);
    if (!final || !pedido.perfis?.length) return final;
    const semBarra = u => new URL(u).pathname.replace(/\/$/, '');
    return semBarra(final) === semBarra(url) ? final : null;
  };
  const finais = {};
  const mapa = fs.existsSync(f.mapa) ? readJSON(f.mapa) : null;
  for (const tela of reconTargets(pedido, {}, {mapa}).screens) finais[tela.url] = await finalValido(tela.url);
  writeJSON(alvos, reconTargets(pedido, finais, {sessoesDir: sessoes(ctx), mapa}));
  const coleta = await node(ctx)('scripts/audit.mjs', ['--design-system', path.join(ctx.skillDir, 'assets', 'design-system.sem-design-system.json'), '--targets', alvos, '--output', f.recon], {onLine: onLine(ctx), signal: ctx.signal});
  if (coleta.code !== 0) return bloqueio(`Coleta de reconhecimento falhou: ${ultimaLinha(coleta.stderr)}`);
  // Sem tela avaliada no reconhecimento não há retrato do DOM: o erro real vale mais que um contrato chutado pelo Claude.
  const cobertura = fs.existsSync(path.join(f.recon, 'audit.json')) ? readJSON(path.join(f.recon, 'audit.json')).coverage ?? [] : [];
  if (!cobertura.some(c => c.status === 'evaluated' || c.status === 'partial-state')) {
    const erros = [...new Set(cobertura.map(c => c.error).filter(Boolean))];
    return bloqueio(`O reconhecimento não avaliou nenhuma tela${erros.length ? `: ${erros.join('; ')}` : '.'}`);
  }
  // O Claude lê conteúdo não confiável (o DOM do site avaliado): só a pasta da execução é gravável, o resto é leitura.
  const somenteLeitura = existentes(ctx.skillDir, pedido.designSystem?.fonte, resolverPerfilCliente(ctx));
  let erro;
  // O contrato escrito pelo Claude é validado; uma recusa volta ao Claude uma vez com a mensagem, como no parecer.
  for (let tentativa = 1; tentativa <= 2; tentativa++) {
    const desde = Date.now() - 1000;
    await chamarClaude(ctx, tentativa === 1 ? 'reconhecimento' : 'reconhecimento-correcao', reconPrompt({pedido, runDir: ctx.runDir, skillDir: ctx.skillDir, scratchCollection: f.recon, previousError: erro, mapa: mapa && {telas: mapa.telas.length}}), [ctx.runDir], somenteLeitura);
    const ausentes = [f.targets, f.ds].filter(a => !gravadoDepois(a, desde));
    if (ausentes.length) return bloqueio(`O Claude não gravou os arquivos esperados: ${ausentes.map(a => path.basename(a)).join(' e ')}.`);
    try {
      const targets = readJSON(f.targets);
      // O login é do app (manual e assistido): o contrato do Claude fica só com o id e a sessão.
      for (const perfil of targets.profiles ?? []) { delete perfil.login; perfil.storageState = path.join(sessoes(ctx), `${perfil.id}.json`); }
      // As telas do mapa são do app: o Claude pode ajustar módulo e título, mas não pode perder tela.
      if (mapa) for (const t of telasDoMapa(mapa)) {
        const existente = targets.screens?.find(s => s.url === t.url);
        if (existente) { if (existente.id !== t.id && !targets.screens.some(s => s.id === t.id)) existente.id = t.id; }
        else if (!targets.screens?.some(s => s.id === t.id)) (targets.screens ??= []).push({...t, ...(pedido.perfis?.length ? {profiles: pedido.perfis} : {})});
      }
      for (const alvo of [...(targets.screens ?? []), ...(targets.journeys ?? [])]) {
        if (alvo.expectedURL) continue;
        const final = await finalValido(alvo.url);
        if (final && new URL(final).href !== new URL(alvo.url).href) alvo.expectedURL = final;
      }
      writeJSON(f.targets, targets);
      validateTargets(structuredClone(targets), ctx.runDir); loadDS(f.ds);
      return ok();
    } catch (error) { erro = error.message; }
  }
  return bloqueio(`Contrato do reconhecimento inválido: ${erro}`);
}

// Login manual assistido: abre o navegador para cada perfil sem sessão recente e espera a pessoa clicar em "Concluí o login" na tela.
export async function loginProfiles(ctx) {
  const {pedido} = ctx;
  for (const id of pedido.perfis ?? []) {
    const sessao = path.join(sessoes(ctx), `${id}.json`);
    if (fs.existsSync(sessao) && Date.now() - fs.statSync(sessao).mtimeMs < SESSAO_VALIDA_MS) continue;
    const sinal = path.join(ctx.runDir, `login-${id}.pronto`); fs.rmSync(sinal, {force: true});
    fs.mkdirSync(sessoes(ctx), {recursive: true});
    const url = pedido.loginUrl || pedido.urlBase;
    ctx.emit?.({tipo: 'aguardando-login', perfil: id, url});
    const r = await node(ctx)(path.join(appDir, 'login-manual.mjs'), ['--url', url, '--out', sessao, '--sinal', sinal], {onLine: onLine(ctx), signal: ctx.signal});
    if (r.code !== 0) return bloqueio(`Login do perfil ${id} não concluído: ${ultimaLinha(r.stderr)}`);
  }
  return ok();
}

export async function collect(ctx) {
  const f = p(ctx);
  const args = ['--design-system', f.ds, '--targets', f.targets, '--output', f.coleta, ...(fs.existsSync(f.codigo) ? ['--source', f.codigo] : [])];
  const r = await node(ctx)('scripts/audit.mjs', args, {onLine: onLine(ctx), signal: ctx.signal});
  if (r.code !== 0) return bloqueio(`Coleta falhou: ${ultimaLinha(r.stderr)}`);
  const audit = readJSON(path.join(f.coleta, 'audit.json'));
  const conta = status => (audit.coverage ?? []).filter(c => c.status === status).length;
  const dados = {avaliadas: conta('evaluated'), parciais: conta('partial-state'), falhas: conta('failed')};
  if (!dados.avaliadas && !dados.parciais) return bloqueio('A coleta não avaliou nenhuma tela: todas as linhas de cobertura falharam.');
  return ok(dados);
}

export async function locate(ctx) {
  const f = p(ctx); const repositorio = ctx.pedido.codigo?.repositorio;
  if (!repositorio) return ok({pulada: true});
  if (!repositorioValido(repositorio)) return bloqueio('repositorio deve ser uma URL https://dev.azure.com/... ou um caminho local absoluto.');
  // Token só para o Azure DevOps, limitado ao host dele e passado por ambiente do processo git: não aparece em ps nem em .git/config.
  let env = {}; let auth = '';
  if (!path.isAbsolute(repositorio)) {
    const token = process.env.AZDO_TOKEN;
    if (!token) return bloqueio('AZDO_TOKEN ausente: defina a variável de ambiente com um token de leitura do Azure DevOps.');
    auth = Buffer.from(`:${token}`).toString('base64');
    env = {GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.https://dev.azure.com/.extraHeader', GIT_CONFIG_VALUE_0: `Authorization: Basic ${auth}`};
  }
  fs.rmSync(f.codigo, {recursive: true, force: true});
  const clone = await (ctx.runCommand ?? runCommand)('git', ['clone', '--depth', '1', '--', repositorio, f.codigo], {env, signal: ctx.signal});
  if (clone.code !== 0) return bloqueio(`Clone do repositório falhou: ${ultimaLinha(clone.stderr).replaceAll(auth || '\0', '***')}`);
  const r = await node(ctx)('scripts/locate.mjs', ['--audit', path.join(f.coleta, 'audit.json'), '--source', f.codigo, '--output', f.candidatos], {onLine: onLine(ctx), signal: ctx.signal});
  if (r.code !== 0) return bloqueio(`Busca de candidatos falhou: ${ultimaLinha(r.stderr)}`);
  return ok({pulada: false});
}

export async function parecer(ctx, previousError) {
  const f = p(ctx); const desde = Date.now() - 1000; const hasSource = fs.existsSync(f.codigo);
  const somenteLeitura = existentes(ctx.skillDir, resolverPerfilCliente(ctx));
  await chamarClaude(ctx, previousError ? 'parecer-correcao' : 'parecer', parecerPrompt({pedido: ctx.pedido, runDir: ctx.runDir, skillDir: ctx.skillDir, collection: f.coleta, hasSource, previousError}), [ctx.runDir], somenteLeitura);
  if (!gravadoDepois(f.parecer, desde)) return bloqueio('O Claude não gravou o arquivo parecer.json.');
  return ok();
}

export async function finalizeRun(ctx) {
  const f = p(ctx); const perfil = resolverPerfilCliente(ctx);
  const args = ['--input', path.join(f.coleta, 'audit.json'), '--review', f.parecer, '--output', f.final,
    ...(fs.existsSync(f.rubrica) ? ['--messages', f.rubrica] : []), ...(fs.existsSync(f.locs) ? ['--locations', f.locs] : []), ...(perfil ? ['--client-profile', perfil] : [])];
  const r = await node(ctx)('scripts/finalize.mjs', args, {onLine: onLine(ctx), signal: ctx.signal});
  // Só falha de validação do parecer ou das localizações volta ao Claude; erro de ambiente (perfil, pasta) não é dele.
  if (r.code !== 0) return {ok: false, bloqueios: [r.stderr.trim() || 'Finalização falhou sem mensagem.'], dados: {recusa: /parecer|localiza|rubrica/i.test(r.stderr)}};
  return ok();
}
