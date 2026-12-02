import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {checkEnvironment, loginProfiles, explore, recon, collect, locate, parecer, finalizeRun} from '../steps.mjs';
import {runNode} from '../proc.mjs';
import {readJSON, writeJSON} from '../../scripts/core.mjs';
import {tmp, skillDir, writeCollection, parecerValido, parecerInvalido, targetsValido, dsWcagOnly, pedidoBase} from './fixtures.mjs';

const fake = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fake-claude.mjs');
process.env.AUDIT_BROWSER_EXECUTABLE = process.execPath;

function ctxFor(over = {}) {
  const outRoot = tmp(); const runDir = path.join(outRoot, 'p1'); fs.mkdirSync(runDir, {recursive: true});
  const eventos = [];
  return {outRoot, id: 'p1', runDir, skillDir, pedido: {...pedidoBase, ...(over.pedido ?? {})}, emit: e => eventos.push(e), eventos,
    claudeBin: fake, sessoesDir: tmp('sessoes-'), ...over, pedido: {...pedidoBase, ...(over.pedido ?? {})}};
}
const fakeWrite = (files, fn) => { process.env.FAKE_CLAUDE_WRITE = JSON.stringify(files); return fn().finally(() => delete process.env.FAKE_CLAUDE_WRITE); };
const nodeDuble = (handlers, chamadas = []) => async (script, args, opts) => {
  chamadas.push({script, args}); const h = handlers[path.basename(script)];
  return h ? (h(args, opts) ?? {code: 0, stdout: '', stderr: ''}) : {code: 0, stdout: '', stderr: ''};
};
const arg = (args, name) => args[args.indexOf(name) + 1];
const auditAvaliado = args => { const out = arg(args, '--output'); fs.mkdirSync(out, {recursive: true}); writeJSON(path.join(out, 'audit.json'), {coverage: [{screen: 'tela-1', status: 'evaluated'}]}); };

test('steps: checkEnvironment com claude inexistente bloqueia citando claude', async () => {
  const r = await checkEnvironment(ctxFor({claudeBin: '/nao/existe/claude'}));
  assert.equal(r.ok, false); assert.ok(r.bloqueios.some(b => /claude/i.test(b)));
});
test('steps: checkEnvironment ok com claude, navegador e pasta gravável', async () => {
  const r = await checkEnvironment(ctxFor());
  assert.equal(r.ok, true, r.bloqueios.join('; '));
});
test('steps: checkEnvironment bloqueia alvo somente-codigo e endereço base inacessível', async () => {
  const a = await checkEnvironment(ctxFor({pedido: {alvo: 'somente-codigo'}}));
  assert.ok(a.bloqueios.some(b => b.includes('somente-codigo')));
  const b = await checkEnvironment(ctxFor({pedido: {urlBase: 'http://127.0.0.1:1'}}));
  assert.ok(b.bloqueios.some(m => m.includes('urlBase')));
});
test('steps: checkEnvironment alcança um endereço base local', async () => {
  const srv = http.createServer((q, s) => s.end('ok')); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  try { const r = await checkEnvironment(ctxFor({pedido: {urlBase: `http://127.0.0.1:${srv.address().port}`}})); assert.equal(r.ok, true, r.bloqueios.join('; ')); }
  finally { srv.close(); }
});
test('steps: recon conclui quando o Claude escreve os dois arquivos e força o storageState dos perfis', async () => {
  const c = ctxFor({urlBase: 'http://localhost:3000', pedido: {urlBase: 'http://localhost:3000'}}); c.runNode = nodeDuble({'audit.mjs': auditAvaliado});
  const r = await fakeWrite({[path.join(c.runDir, 'targets.json')]: targetsValido, [path.join(c.runDir, 'design-system.audit.json')]: dsWcagOnly()}, () => recon(c));
  assert.equal(r.ok, true, r.bloqueios.join('; '));
  assert.equal(readJSON(path.join(c.runDir, 'targets.json')).profiles[0].storageState, path.join(c.sessoesDir, 'gestor.json'));
  assert.ok(fs.existsSync(path.join(c.runDir, 'log', 'reconhecimento.log')));
});
test('steps: recon bloqueia citando os dois arquivos esperados quando o Claude não escreve nada', async () => {
  const c = ctxFor({pedido: {urlBase: 'http://localhost:3000'}}); c.runNode = nodeDuble({'audit.mjs': auditAvaliado});
  const r = await recon(c);
  assert.equal(r.ok, false); const m = r.bloqueios.join(' ');
  assert.ok(m.includes('targets.json') && m.includes('design-system.audit.json'));
});
test('steps: recon bloqueia quando a coleta de reconhecimento falha', async () => {
  const c = ctxFor({pedido: {urlBase: 'http://localhost:3000'}}); c.runNode = nodeDuble({'audit.mjs': () => ({code: 1, stdout: '', stderr: 'Coleta não concluída: boom'})});
  const r = await recon(c); assert.equal(r.ok, false); assert.match(r.bloqueios.join(' '), /boom/);
});
test('steps: recon dá uma segunda chance quando o contrato é inválido e passa o erro ao Claude', async () => {
  const c = ctxFor({pedido: {urlBase: 'http://localhost:3000'}}); c.runNode = nodeDuble({'audit.mjs': auditAvaliado});
  const prompts = []; const ruim = {...targetsValido, screens: [{...targetsValido.screens[0], expectedURL: '^http://localhost:3000/$'}]};
  c.runClaude = async ({prompt}) => { prompts.push(prompt); writeJSON(path.join(c.runDir, 'targets.json'), prompts.length === 1 ? ruim : targetsValido); fs.writeFileSync(path.join(c.runDir, 'design-system.audit.json'), dsWcagOnly()); return {code: 0, text: ''}; };
  const r = await recon(c);
  assert.equal(r.ok, true, r.bloqueios.join('; ')); assert.equal(prompts.length, 2);
  assert.match(prompts[1], /expectedURL deve ser a URL absoluta/);
});
test('steps: recon bloqueia com a mensagem do contrato depois de duas tentativas inválidas', async () => {
  const c = ctxFor({pedido: {urlBase: 'http://localhost:3000'}}); c.runNode = nodeDuble({'audit.mjs': auditAvaliado}); let n = 0;
  const ruim = {...targetsValido, screens: [{...targetsValido.screens[0], expectedURL: 'x'}]};
  c.runClaude = async () => { n++; writeJSON(path.join(c.runDir, 'targets.json'), ruim); fs.writeFileSync(path.join(c.runDir, 'design-system.audit.json'), dsWcagOnly()); return {code: 0, text: ''}; };
  const r = await recon(c); assert.equal(r.ok, false); assert.equal(n, 2); assert.match(r.bloqueios.join(' '), /Contrato do reconhecimento inválido.*expectedURL/s);
});
test('steps: o Claude recebe skill, design system e perfil do cliente só para leitura, e a pasta da execução para escrita', async () => {
  const perfil = tmp('perfil-'); fs.writeFileSync(path.join(perfil, 'perfil.json'), '{}');
  const c = ctxFor({pedido: {urlBase: 'http://localhost:3000', perfilCliente: perfil}}); c.runNode = nodeDuble({'audit.mjs': auditAvaliado}); let opts;
  c.runClaude = async o => { opts = o; return {code: 0, text: ''}; };
  await recon(c);
  assert.deepEqual(opts.addDirs, [c.runDir]); assert.ok(opts.readOnlyDirs.includes(skillDir) && opts.readOnlyDirs.includes(perfil));
  assert.ok(!opts.readOnlyDirs.includes(c.runDir));
});
test('steps: checkEnvironment bloqueia perfil do cliente sem perfil.json antes de gastar a coleta', async () => {
  const r = await checkEnvironment(ctxFor({pedido: {perfilCliente: '/nao/existe/perfil-cliente'}}));
  assert.equal(r.ok, false); assert.ok(r.bloqueios.some(b => b.includes('perfil.json')));
});
test('steps: finalizeRun com falha que não é do parecer não pede nova rodada ao Claude', async () => {
  const c = ctxFor({pedido: {perfilCliente: '/nao/existe/perfil-cliente'}}); writeCollection(path.join(c.runDir, 'coleta')); writeJSON(path.join(c.runDir, 'parecer.json'), parecerValido);
  const r = await finalizeRun(c); assert.equal(r.ok, false); assert.ok(!r.dados?.recusa); assert.match(r.bloqueios.join(' '), /perfil\.json/);
});
async function servidorComRedirecionamento() {
  const srv = http.createServer((q, r) => { if (q.url === '/final') { r.end('ok'); } else { r.writeHead(302, {location: '/final'}); r.end(); } });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); return {srv, base: `http://127.0.0.1:${srv.address().port}`};
}
test('steps: recon resolve o redirecionamento e passa expectedURL à coleta de reconhecimento', async () => {
  const {srv, base} = await servidorComRedirecionamento();
  try {
    const c = ctxFor({pedido: {urlBase: base, telas: '/'}}); let alvos;
    c.runNode = nodeDuble({'audit.mjs': args => { alvos = readJSON(arg(args, '--targets')); const out = arg(args, '--output'); fs.mkdirSync(out, {recursive: true}); writeJSON(path.join(out, 'audit.json'), {coverage: [{screen: 'tela-1', status: 'evaluated'}]}); }});
    await recon(c);
    assert.equal(alvos.screens[0].expectedURL, base + '/final');
  } finally { srv.close(); }
});
test('steps: recon completa expectedURL no targets.json escrito pelo Claude quando falta', async () => {
  const {srv, base} = await servidorComRedirecionamento();
  try {
    const c = ctxFor({pedido: {urlBase: base, telas: '/'}}); c.runNode = nodeDuble({'audit.mjs': args => { const out = arg(args, '--output'); fs.mkdirSync(out, {recursive: true}); writeJSON(path.join(out, 'audit.json'), {coverage: [{screen: 'tela-1', status: 'evaluated'}]}); }});
    const t = {...targetsValido, profiles: [], screens: [{id: 'home', module: 'Início', title: 'Home', url: base + '/', readySelector: 'body'}]};
    const r = await fakeWrite({[path.join(c.runDir, 'targets.json')]: t, [path.join(c.runDir, 'design-system.audit.json')]: dsWcagOnly()}, () => recon(c));
    assert.equal(r.ok, true, r.bloqueios.join('; ')); assert.equal(readJSON(path.join(c.runDir, 'targets.json')).screens[0].expectedURL, base + '/final');
  } finally { srv.close(); }
});
test('steps: recon para com o erro real quando a coleta de reconhecimento não avalia nenhuma tela, sem chamar o Claude', async () => {
  const c = ctxFor({pedido: {urlBase: 'http://localhost:3000'}}); let chamou = false; c.runClaude = async () => { chamou = true; return {code: 0, text: ''}; };
  c.runNode = nodeDuble({'audit.mjs': args => { const out = arg(args, '--output'); fs.mkdirSync(out, {recursive: true}); writeJSON(path.join(out, 'audit.json'), {coverage: [{screen: 'tela-1', status: 'failed', error: 'URL final diferente da esperada.'}]}); }});
  const r = await recon(c); assert.equal(r.ok, false); assert.equal(chamou, false);
  assert.match(r.bloqueios.join(' '), /nenhuma tela/i); assert.match(r.bloqueios.join(' '), /URL final diferente da esperada/);
});
test('steps: loginProfiles abre o login manual por perfil sem sessão recente, avisa a tela e pula sessão com menos de 12 h', async () => {
  const c = ctxFor({pedido: {urlBase: 'http://localhost:3000', perfis: ['gestor'], loginUrl: 'http://localhost:3000/entrar'}}); const chamadas = []; c.runNode = nodeDuble({}, chamadas);
  const storage = path.join(c.sessoesDir, 'gestor.json');
  let r = await loginProfiles(c);
  assert.equal(r.ok, true); assert.equal(chamadas.length, 1);
  assert.equal(path.basename(chamadas[0].script), 'login-manual.mjs'); assert.equal(arg(chamadas[0].args, '--url'), 'http://localhost:3000/entrar');
  assert.equal(arg(chamadas[0].args, '--out'), storage); assert.equal(arg(chamadas[0].args, '--sinal'), path.join(c.runDir, 'login-gestor.pronto'));
  assert.ok(c.eventos.some(e => e.tipo === 'aguardando-login' && e.perfil === 'gestor' && e.url === 'http://localhost:3000/entrar'));
  fs.mkdirSync(c.sessoesDir, {recursive: true}); fs.writeFileSync(storage, '{}'); chamadas.length = 0; r = await loginProfiles(c);
  assert.equal(chamadas.length, 0);
});
test('steps: loginProfiles usa o endereço base quando não há endereço de login e não faz nada sem perfis', async () => {
  const c = ctxFor({pedido: {urlBase: 'http://localhost:3000', perfis: ['a']}}); const chamadas = []; c.runNode = nodeDuble({}, chamadas);
  await loginProfiles(c); assert.equal(arg(chamadas[0].args, '--url'), 'http://localhost:3000');
  const d = ctxFor({pedido: {urlBase: 'http://localhost:3000', perfis: []}}); const outras = []; d.runNode = nodeDuble({}, outras);
  assert.equal((await loginProfiles(d)).ok, true); assert.equal(outras.length, 0);
});
test('steps: loginProfiles bloqueia quando o login manual não termina', async () => {
  const c = ctxFor({pedido: {urlBase: 'http://localhost:3000', perfis: ['gestor']}}); c.runNode = nodeDuble({'login-manual.mjs': () => ({code: 1, stdout: '', stderr: 'Tempo esgotado esperando o login.'})});
  const r = await loginProfiles(c); assert.equal(r.ok, false); assert.match(r.bloqueios.join(' '), /gestor.*Tempo esgotado/s);
});
test('steps: recon com perfis coleta já logado, não toma a página de login como endereço esperado e remove o login do contrato do Claude', async () => {
  const srv = http.createServer((q, r) => { if (q.url.startsWith('/entrar')) r.end('login'); else { r.writeHead(302, {location: '/entrar'}); r.end(); } });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const c = ctxFor({pedido: {urlBase: base, telas: '/painel', perfis: ['gestor']}}); let alvos;
    c.runNode = nodeDuble({'audit.mjs': args => { alvos = readJSON(arg(args, '--targets')); const out = arg(args, '--output'); fs.mkdirSync(out, {recursive: true}); writeJSON(path.join(out, 'audit.json'), {coverage: [{screen: 'tela-1', status: 'evaluated'}]}); }});
    const t = {...targetsValido, profiles: [{id: 'gestor', login: {url: base + '/entrar', successURL: '/x', steps: [{action: 'fill', selector: '#u', valueFromEnv: 'X'}]}}], screens: [{id: 'painel', module: 'M', title: 'Painel', url: base + '/painel', readySelector: 'body', profiles: ['gestor']}]};
    const r = await fakeWrite({[path.join(c.runDir, 'targets.json')]: t, [path.join(c.runDir, 'design-system.audit.json')]: dsWcagOnly()}, () => recon(c));
    assert.equal(r.ok, true, r.bloqueios.join('; '));
    assert.equal(alvos.profiles[0].storageState, path.join(c.sessoesDir, 'gestor.json')); assert.equal('expectedURL' in alvos.screens[0], false);
    const final = readJSON(path.join(c.runDir, 'targets.json')); assert.equal('login' in final.profiles[0], false); assert.equal('expectedURL' in final.screens[0], false);
  } finally { srv.close(); }
});
test('steps: collect conclui com cobertura parcial e conta as falhas', async () => {
  const c = ctxFor(); writeJSON(path.join(c.runDir, 'targets.json'), targetsValido); fs.writeFileSync(path.join(c.runDir, 'design-system.audit.json'), dsWcagOnly());
  const cov = [{screen: 'a', state: 'i', profile: 'anonimo', viewport: '1366x768', status: 'evaluated'}, {screen: 'b', state: 'i', profile: 'anonimo', viewport: '1366x768', status: 'failed'}, {screen: 'c', state: 'i', profile: 'anonimo', viewport: '1366x768', status: 'partial-state'}];
  c.runNode = nodeDuble({'audit.mjs': args => { const out = arg(args, '--output'); fs.mkdirSync(out, {recursive: true}); writeJSON(path.join(out, 'audit.json'), {coverage: cov}); }});
  const r = await collect(c);
  assert.equal(r.ok, true, r.bloqueios.join('; ')); assert.deepEqual([r.dados.avaliadas, r.dados.parciais, r.dados.falhas], [1, 1, 1]);
});
test('steps: collect bloqueia quando nenhuma linha foi avaliada', async () => {
  const c = ctxFor(); writeJSON(path.join(c.runDir, 'targets.json'), targetsValido); fs.writeFileSync(path.join(c.runDir, 'design-system.audit.json'), dsWcagOnly());
  c.runNode = nodeDuble({'audit.mjs': args => { const out = arg(args, '--output'); fs.mkdirSync(out, {recursive: true}); writeJSON(path.join(out, 'audit.json'), {coverage: [{screen: 'b', state: 'i', profile: 'anonimo', viewport: '1366x768', status: 'failed'}]}); }});
  const r = await collect(c); assert.equal(r.ok, false); assert.match(r.bloqueios.join(' '), /nenhuma/i);
});
test('steps: locate sem repositório é pulada sem chamar nada', async () => {
  const c = ctxFor(); const chamadas = []; c.runNode = nodeDuble({}, chamadas);
  const r = await locate(c); assert.equal(r.ok, true); assert.equal(r.dados.pulada, true); assert.equal(chamadas.length, 0);
});
test('steps: locate manda o token só por ambiente, limitado ao host do Azure DevOps, com -- antes do repositório', async () => {
  const repo = 'https://dev.azure.com/org/proj/_git/repo';
  const c = ctxFor({pedido: {codigo: {tecnologias: [], repositorio: repo}}}); c.runNode = nodeDuble({}); let visto;
  c.runCommand = async (cmd, args, opts) => { visto = {cmd, args, env: opts.env}; return {code: 1, stdout: '', stderr: 'falhou'}; };
  process.env.AZDO_TOKEN = 'token-secreto-de-teste';
  try { await locate(c); } finally { delete process.env.AZDO_TOKEN; }
  assert.equal(visto.cmd, 'git'); assert.ok(!visto.args.join(' ').includes('Basic') && !visto.args.join(' ').includes('token-secreto'));
  assert.equal(visto.env.GIT_CONFIG_KEY_0, 'http.https://dev.azure.com/.extraHeader'); assert.match(visto.env.GIT_CONFIG_VALUE_0, /^Authorization: Basic /);
  assert.equal(visto.args[visto.args.indexOf('--') + 1], repo);
});
test('steps: locate bloqueia repositório fora do Azure DevOps e não manda o token a ele', async () => {
  const c = ctxFor({pedido: {codigo: {tecnologias: [], repositorio: 'https://evil.example/x.git'}}}); let chamou = false; c.runCommand = async () => { chamou = true; return {code: 0, stdout: '', stderr: ''}; };
  process.env.AZDO_TOKEN = 't';
  try { const r = await locate(c); assert.equal(r.ok, false); assert.match(r.bloqueios.join(' '), /repositorio/); assert.equal(chamou, false); } finally { delete process.env.AZDO_TOKEN; }
});
test('steps: locate clona repositório local sem exigir AZDO_TOKEN', async () => {
  const origem = tmp('origem-'); execFileSync('git', ['init', '-q'], {cwd: origem}); fs.writeFileSync(path.join(origem, 'a.css'), '.nav{}');
  execFileSync('git', ['add', '.'], {cwd: origem}); execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'x'], {cwd: origem});
  const c = ctxFor({pedido: {codigo: {tecnologias: [], repositorio: origem}}}); fs.mkdirSync(path.join(c.runDir, 'coleta')); writeJSON(path.join(c.runDir, 'coleta', 'audit.json'), {findings: []});
  c.runNode = nodeDuble({'locate.mjs': args => writeJSON(arg(args, '--output'), {candidates: {}})});
  const antes = process.env.AZDO_TOKEN; delete process.env.AZDO_TOKEN;
  try { const r = await locate(c); assert.equal(r.ok, true, r.bloqueios.join('; ')); assert.ok(fs.existsSync(path.join(c.runDir, 'codigo', 'a.css'))); } finally { if (antes) process.env.AZDO_TOKEN = antes; }
});
test('steps: locate sem AZDO_TOKEN bloqueia citando a variável', async () => {
  const c = ctxFor({pedido: {codigo: {tecnologias: [], repositorio: 'https://dev.azure.com/o/p/_git/r'}}}); c.runNode = nodeDuble({});
  const antes = process.env.AZDO_TOKEN; delete process.env.AZDO_TOKEN;
  try { const r = await locate(c); assert.equal(r.ok, false); assert.match(r.bloqueios.join(' '), /AZDO_TOKEN/); } finally { if (antes) process.env.AZDO_TOKEN = antes; }
});
test('steps: locate clona somente leitura sem gravar o token no .git/config e gera candidatos', async () => {
  const origem = tmp('origem-'); execFileSync('git', ['init', '-q'], {cwd: origem}); fs.writeFileSync(path.join(origem, 'a.css'), '.nav{}');
  execFileSync('git', ['add', '.'], {cwd: origem}); execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'x'], {cwd: origem});
  const c = ctxFor({pedido: {codigo: {tecnologias: [], repositorio: origem}}}); fs.mkdirSync(path.join(c.runDir, 'coleta')); writeJSON(path.join(c.runDir, 'coleta', 'audit.json'), {findings: []});
  const chamadas = []; c.runNode = nodeDuble({'locate.mjs': args => writeJSON(arg(args, '--output'), {candidates: {}})}, chamadas);
  process.env.AZDO_TOKEN = 'token-secreto-de-teste';
  try {
    const r = await locate(c); assert.equal(r.ok, true, r.bloqueios.join('; '));
    assert.ok(fs.existsSync(path.join(c.runDir, 'codigo', 'a.css'))); assert.ok(fs.existsSync(path.join(c.runDir, 'candidatos.json')));
    const cfg = fs.readFileSync(path.join(c.runDir, 'codigo', '.git', 'config'), 'utf8');
    assert.doesNotMatch(cfg, /authorization|token-secreto/i);
    assert.equal(arg(chamadas[0].args, '--source'), path.join(c.runDir, 'codigo'));
  } finally { delete process.env.AZDO_TOKEN; }
});
test('steps: parecer conclui quando o Claude grava parecer.json e bloqueia quando não grava', async () => {
  const c = ctxFor(); fs.mkdirSync(path.join(c.runDir, 'coleta'));
  let r = await parecer(c); assert.equal(r.ok, false); assert.match(r.bloqueios.join(' '), /parecer\.json/);
  r = await fakeWrite({[path.join(c.runDir, 'parecer.json')]: parecerValido}, () => parecer(c)); assert.equal(r.ok, true, r.bloqueios.join('; '));
});
test('steps: finalizeRun gera final/report.html com parecer válido', async () => {
  const c = ctxFor(); writeCollection(path.join(c.runDir, 'coleta')); writeJSON(path.join(c.runDir, 'parecer.json'), parecerValido);
  const r = await finalizeRun(c); assert.equal(r.ok, true, r.bloqueios.join('; '));
  assert.ok(fs.existsSync(path.join(c.runDir, 'final', 'report.html')));
});
test('steps: finalizeRun recusado devolve dados.recusa e a mensagem com o campo faltante', async () => {
  const c = ctxFor(); writeCollection(path.join(c.runDir, 'coleta')); writeJSON(path.join(c.runDir, 'parecer.json'), parecerInvalido);
  const r = await finalizeRun(c); assert.equal(r.ok, false); assert.equal(r.dados.recusa, true); assert.match(r.bloqueios.join(' '), /observed/);
});

const mapaFixture = {geradoEm: 'x', urlInicial: 'http://localhost:3000/', profundidade: 3, maxTelas: 25, limitado: false, pulados: [{url: 'http://localhost:3000/sair', motivo: 'ação de risco'}], telas: [
  {id: 'n1', url: 'http://localhost:3000/', titulo: 'Início', profundidade: 0, pai: null, rotulo: 'Início', via: 'semente', passos: []},
  {id: 'n2', url: 'http://localhost:3000/metas', titulo: 'Metas', profundidade: 1, pai: 'n1', rotulo: 'Metas', via: 'link', passos: []}]};
test('steps: explore é pulada quando a exploração está desligada', async () => {
  const c = ctxFor({pedido: {urlBase: 'http://localhost:3000'}}); const chamadas = []; c.runNode = nodeDuble({}, chamadas);
  const r = await explore(c); assert.equal(r.ok, true); assert.equal(r.dados.pulada, true); assert.equal(chamadas.length, 0);
});
test('steps: explore chama o rastreador com limites, sessão do primeiro perfil e sementes, e grava o mapa legível', async () => {
  const c = ctxFor({pedido: {urlBase: 'http://localhost:3000', explorar: true, profundidade: 2, maxTelas: 10, telas: '/extra /outra', perfis: ['gestor', 'colab']}}); const chamadas = [];
  c.runNode = nodeDuble({'explorar.mjs': args => writeJSON(arg(args, '--out'), mapaFixture)}, chamadas);
  const r = await explore(c); assert.equal(r.ok, true, r.bloqueios.join('; ')); assert.deepEqual([r.dados.telas, r.dados.limitado], [2, false]);
  const a = chamadas[0].args; assert.equal(path.basename(chamadas[0].script), 'explorar.mjs');
  assert.equal(arg(a, '--url'), 'http://localhost:3000'); assert.equal(arg(a, '--profundidade'), '2'); assert.equal(arg(a, '--max'), '10'); assert.equal(arg(a, '--storage'), path.join(c.sessoesDir, 'gestor.json'));
  assert.deepEqual(a.filter((x, i) => a[i - 1] === '--semente'), ['http://localhost:3000/extra', 'http://localhost:3000/outra']);
  assert.match(fs.readFileSync(path.join(c.runDir, 'mapa-navegacao.md'), 'utf8'), /# Mapa de navegação/);
  assert.ok(c.eventos.some(e => e.tipo === 'log' && /Metas/.test(e.linha)));
});
test('steps: explore bloqueia quando o rastreador falha ou não encontra nenhuma tela', async () => {
  const a = ctxFor({pedido: {urlBase: 'http://localhost:3000', explorar: true}}); a.runNode = nodeDuble({'explorar.mjs': () => ({code: 1, stdout: '', stderr: 'Exploração não concluída: boom'})});
  assert.match((await explore(a)).bloqueios.join(' '), /boom/);
  const b = ctxFor({pedido: {urlBase: 'http://localhost:3000', explorar: true}}); b.runNode = nodeDuble({'explorar.mjs': args => writeJSON(arg(args, '--out'), {...mapaFixture, telas: []})});
  const r = await explore(b); assert.equal(r.ok, false); assert.match(r.bloqueios.join(' '), /nenhuma tela/i);
});
test('steps: recon com mapa coleta as telas do mapa e devolve ao targets as que o Claude esqueceu', async () => {
  const c = ctxFor({pedido: {urlBase: 'http://localhost:3000', explorar: true}}); let alvos; writeJSON(path.join(c.runDir, 'mapa-navegacao.json'), mapaFixture);
  c.runNode = nodeDuble({'audit.mjs': args => { alvos = readJSON(arg(args, '--targets')); const out = arg(args, '--output'); fs.mkdirSync(out, {recursive: true}); writeJSON(path.join(out, 'audit.json'), {coverage: [{screen: 'inicio', status: 'evaluated'}]}); }});
  const t = {...targetsValido, profiles: [], screens: [{id: 'inicio', module: 'Início', title: 'Home', url: 'http://localhost:3000/', readySelector: 'main'}]};
  const r = await fakeWrite({[path.join(c.runDir, 'targets.json')]: t, [path.join(c.runDir, 'design-system.audit.json')]: dsWcagOnly()}, () => recon(c));
  assert.equal(r.ok, true, r.bloqueios.join('; ')); assert.deepEqual(alvos.screens.map(x => x.id), ['inicio', 'metas']);
  assert.deepEqual(readJSON(path.join(c.runDir, 'targets.json')).screens.map(x => x.id), ['inicio', 'metas']);
  assert.equal(readJSON(path.join(c.runDir, 'targets.json')).screens[0].readySelector, 'main');
});

test('steps: recon troca o id que o Claude deu à tela pelo id do mapa quando a URL é a mesma e deixa a jornada intacta', async () => {
  const c = ctxFor({pedido: {urlBase: 'http://localhost:3000', explorar: true}}); writeJSON(path.join(c.runDir, 'mapa-navegacao.json'), mapaFixture);
  c.runNode = nodeDuble({'audit.mjs': auditAvaliado});
  const t = {...targetsValido, profiles: [], screens: [{id: 'n1', module: 'M', title: 'Home', url: 'http://localhost:3000/', readySelector: 'main'}, {id: 'n2', module: 'M', title: 'Metas', url: 'http://localhost:3000/metas', readySelector: 'main'}],
    journeys: [{id: 'criar-meta', module: 'M', title: 'Criar meta', url: 'http://localhost:3000/metas', steps: [{action: 'waitFor', selector: 'main', capture: 'inicio'}]}]};
  const r = await fakeWrite({[path.join(c.runDir, 'targets.json')]: t, [path.join(c.runDir, 'design-system.audit.json')]: dsWcagOnly()}, () => recon(c));
  assert.equal(r.ok, true, r.bloqueios.join('; ')); const final = readJSON(path.join(c.runDir, 'targets.json'));
  assert.deepEqual(final.screens.map(x => x.id), ['inicio', 'metas']); assert.equal(final.journeys[0].id, 'criar-meta');
});

test('steps: o bloqueio de Chromium ausente manda rodar o instalador da skill', async () => {
  const antes = process.env.AUDIT_BROWSER_EXECUTABLE; process.env.AUDIT_BROWSER_EXECUTABLE = '/nao/existe/chromium';
  try { const r = await checkEnvironment(ctxFor()); assert.ok(r.bloqueios.some(b => /Chromium/.test(b) && b.includes('node app/instalar.mjs'))); } finally { process.env.AUDIT_BROWSER_EXECUTABLE = antes; }
});
