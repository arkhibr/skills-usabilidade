import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {verificarEInstalar} from '../instalar.mjs';
import {skillDir} from './fixtures.mjs';

const RAIZ = '/skill';
const DEPS = ['playwright', '@babel/parser', 'postcss'].map(d => `${RAIZ}/node_modules/${d}/package.json`);
const CHROMIUM = '/cache/chromium/chrome';
const HOME = '/home/u'; const DESTINO = `${HOME}/.claude/skills/audit-ui-design-system`;
function cenario({presentes = [...DEPS, CHROMIUM, DESTINO], destinoAponta = RAIZ, linkFalha = false, raiz = RAIZ, env = {}, node = '24.1.0', npm = true, claude = true, gravavel = true, instalaDeps = true, instalaChromium = true, somenteVerificar = false} = {}) {
  const existentes = new Set(presentes); const chamadas = []; const c = {};
  Object.assign(c, {chamadas, existentes});
  return Object.assign(c, { links: [], opcoes: {skillRoot: raiz, home: HOME, versaoNode: node, somenteVerificar, env, existe: f => existentes.has(f), gravavel: () => gravavel, caminhoChromium: async () => CHROMIUM,
    realpath: f => (f === DESTINO ? destinoAponta : f), criarPasta() {}, criarLink(alvo, destino) { if (linkFalha) throw new Error('EPERM'); c.links.push([alvo, destino]); existentes.add(destino); },
    executar: async (cmd, args, o = {}) => {
      chamadas.push({cmd, args, cwd: o.cwd});
      if (args[0] === '--version') return {code: (cmd === 'npm' ? npm : claude) ? 0 : 1};
      if (cmd === 'npm' && args[0] === 'ci') { if (instalaDeps) DEPS.forEach(d => existentes.add(d)); return {code: instalaDeps ? 0 : 1}; }
      if (args.includes('install') && args.includes('chromium')) { if (instalaChromium) existentes.add(CHROMIUM); return {code: instalaChromium ? 0 : 1}; }
      return {code: 0};
    }}});
}
const instalacoes = c => c.chamadas.filter(x => (x.cmd === 'npm' && x.args[0] === 'ci') || x.args.includes('install'));

test('instalar: com tudo presente não instala nada e termina PRONTO', async () => {
  const c = cenario(); const r = await verificarEInstalar(c.opcoes);
  assert.equal(r.ok, true); assert.equal(instalacoes(c).length, 0); assert.equal(r.linhas.at(-1), 'PRONTO');
  for (const item of ['node', 'npm', 'dependencias', 'chromium', 'claude']) assert.ok(r.linhas.some(l => l.startsWith(`OK ${item}`)), item);
});
test('instalar: sem dependências roda npm ci na pasta da skill, sem scripts, e confere depois', async () => {
  const c = cenario({presentes: [CHROMIUM]}); const r = await verificarEInstalar(c.opcoes);
  const ci = instalacoes(c)[0]; assert.deepEqual([ci.cmd, ci.args, ci.cwd], ['npm', ['ci', '--omit=dev', '--ignore-scripts', '--no-fund', '--no-audit'], RAIZ]);
  assert.equal(r.ok, true); assert.ok(r.linhas.includes('INSTALANDO dependencias')); assert.ok(r.linhas.includes('INSTALADO dependencias'));
});
test('instalar: dependência parcial também conta como faltando', async () => {
  const c = cenario({presentes: [...DEPS.slice(0, 2), CHROMIUM]}); await verificarEInstalar(c.opcoes); assert.equal(instalacoes(c).length, 1);
});
test('instalar: sem Chromium chama o instalador do Playwright com o node atual e confere depois', async () => {
  const c = cenario({presentes: [...DEPS]}); const r = await verificarEInstalar(c.opcoes);
  const inst = instalacoes(c)[0]; assert.equal(inst.cmd, process.execPath); assert.equal(inst.args[0], path.join(RAIZ, 'node_modules/playwright/cli.js')); assert.deepEqual(inst.args.slice(1), ['install', 'chromium']);
  assert.equal(r.ok, true); assert.ok(r.linhas.includes('INSTALADO chromium'));
});
test('instalar: AUDIT_BROWSER_EXECUTABLE existente dispensa baixar o Chromium', async () => {
  const c = cenario({presentes: [...DEPS, '/meu/chrome']}); c.opcoes.env = {AUDIT_BROWSER_EXECUTABLE: '/meu/chrome'}; const r = await verificarEInstalar(c.opcoes);
  assert.equal(instalacoes(c).length, 0); assert.ok(r.linhas.some(l => l.startsWith('OK chromium') && l.includes('/meu/chrome')));
});
test('instalar: Node antigo e npm ausente viram FALTA com a instrução e nada é instalado', async () => {
  const a = cenario({node: '22.4.0', presentes: []}); const ra = await verificarEInstalar(a.opcoes);
  assert.equal(ra.ok, false); assert.ok(ra.linhas.some(l => /^FALTA node versao=22\.4\.0 necessario=24\+/.test(l))); assert.equal(instalacoes(a).length, 0); assert.equal(ra.linhas.at(-1), 'PENDENTE');
  const b = cenario({npm: false, presentes: []}); const rb = await verificarEInstalar(b.opcoes);
  assert.ok(rb.linhas.some(l => l.startsWith('FALTA npm'))); assert.equal(instalacoes(b).length, 0);
});
test('instalar: pasta da skill sem permissão de escrita explica e não tenta instalar', async () => {
  const c = cenario({presentes: [], gravavel: false}); const r = await verificarEInstalar(c.opcoes);
  assert.equal(r.ok, false); assert.ok(r.linhas.some(l => l.startsWith('FALTA gravacao') && l.includes(RAIZ))); assert.equal(instalacoes(c).length, 0);
});
test('instalar: falha do npm ci vira FALTA dependencias e o Chromium não é tentado', async () => {
  const c = cenario({presentes: [], instalaDeps: false}); const r = await verificarEInstalar(c.opcoes);
  assert.equal(r.ok, false); assert.ok(r.linhas.some(l => l.startsWith('FALTA dependencias'))); assert.ok(r.linhas.some(l => l.startsWith('FALTA chromium') && /dependências/.test(l)));
  assert.equal(instalacoes(c).filter(x => x.args.includes('chromium')).length, 0);
});
test('instalar: falha ao baixar o Chromium vira FALTA chromium; claude ausente vira FALTA claude', async () => {
  const a = cenario({presentes: [...DEPS], instalaChromium: false}); assert.ok((await verificarEInstalar(a.opcoes)).linhas.some(l => l.startsWith('FALTA chromium')));
  const b = cenario({claude: false}); assert.ok((await verificarEInstalar(b.opcoes)).linhas.some(l => l.startsWith('FALTA claude')));
});
test('instalar: --verificar só confere, não instala e termina PENDENTE quando algo falta', async () => {
  const c = cenario({presentes: [], somenteVerificar: true}); const r = await verificarEInstalar(c.opcoes);
  assert.equal(instalacoes(c).length, 0); assert.equal(r.ok, false); assert.ok(r.linhas.some(l => l.startsWith('FALTA dependencias'))); assert.equal(r.linhas.at(-1), 'PENDENTE');
});
test('instalar: a linha de comando existe, usa só módulos nativos e --ajuda sai com 0', () => {
  const r = spawnSync(process.execPath, [path.join(skillDir, 'app/instalar.mjs'), '--ajuda'], {encoding: 'utf8'}); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /--verificar/); assert.match(r.stdout, /PRONTO/);
});

test('instalar, run e start: executam quando chamados por um caminho com atalho (symlink), como a skill instalada por link', async () => {
  const fs = await import('node:fs'); const os = await import('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'link-')); const atalho = path.join(dir, 'skill'); fs.symlinkSync(skillDir, atalho);
  for (const [script, marca] of [['instalar.mjs', /--verificar/], ['run.mjs', /--pedido/], ['start.mjs', /--saida/]]) {
    const r = spawnSync(process.execPath, [path.join(atalho, 'app', script), '--ajuda'], {encoding: 'utf8'});
    assert.equal(r.status, 0, `${script}: ${r.stderr}`); assert.match(r.stdout, marca, script);
  }
});

test('instalar: skill ainda não registrada vira link em ~/.claude/skills e a saída diz como chamar', async () => {
  const c = cenario({presentes: [...DEPS, CHROMIUM]}); const r = await verificarEInstalar(c.opcoes);
  assert.deepEqual(c.links, [[RAIZ, DESTINO]]); assert.ok(r.linhas.includes('INSTALANDO skill')); assert.ok(r.linhas.includes(`INSTALADO skill ${DESTINO}`));
  assert.ok(r.linhas.some(l => l.startsWith('PROXIMO') && l.includes('/audit-ui-design-system'))); assert.equal(r.linhas.at(-1), 'PRONTO'); assert.equal(r.ok, true);
});
test('instalar: skill já registrada apontando para esta pasta não cria link', async () => {
  const c = cenario(); const r = await verificarEInstalar(c.opcoes); assert.equal(c.links.length, 0); assert.ok(r.linhas.includes(`OK skill ${DESTINO}`));
});
test('instalar: outra cópia da skill no destino vira AVISO, não é sobrescrita e não impede o PRONTO', async () => {
  const c = cenario({destinoAponta: '/outra/copia'}); const r = await verificarEInstalar(c.opcoes);
  assert.equal(c.links.length, 0); assert.ok(r.linhas.some(l => l.startsWith('AVISO skill') && l.includes('/outra/copia'))); assert.equal(r.ok, true);
});
test('instalar: skill instalada direto em .claude/skills já está registrada', async () => {
  const raiz = `${HOME}/.claude/skills/audit-ui-design-system`; const c = cenario({raiz, presentes: [`${raiz}/node_modules/playwright/package.json`, `${raiz}/node_modules/@babel/parser/package.json`, `${raiz}/node_modules/postcss/package.json`, CHROMIUM]});
  const r = await verificarEInstalar(c.opcoes); assert.equal(c.links.length, 0); assert.ok(r.linhas.some(l => l.startsWith('OK skill'))); assert.equal(r.ok, true);
});
test('instalar: CLAUDE_CONFIG_DIR muda o destino do registro', async () => {
  const c = cenario({presentes: [...DEPS, CHROMIUM], env: {CLAUDE_CONFIG_DIR: '/cfg/claude'}}); await verificarEInstalar(c.opcoes);
  assert.deepEqual(c.links, [[RAIZ, '/cfg/claude/skills/audit-ui-design-system']]);
});
test('instalar: --verificar sem skill registrada acusa FALTA e não cria link', async () => {
  const c = cenario({presentes: [...DEPS, CHROMIUM], somenteVerificar: true}); const r = await verificarEInstalar(c.opcoes);
  assert.equal(c.links.length, 0); assert.equal(r.ok, false); assert.ok(r.linhas.some(l => l.startsWith('FALTA skill')));
});
test('instalar: falha ao criar o link vira FALTA skill com o comando para fazer à mão', async () => {
  const c = cenario({presentes: [...DEPS, CHROMIUM], linkFalha: true}); const r = await verificarEInstalar(c.opcoes);
  assert.equal(r.ok, false); assert.ok(r.linhas.some(l => l.startsWith('FALTA skill') && l.includes(DESTINO) && l.includes(RAIZ)));
});
test('instalar: de ponta a ponta, o CLI registra a skill num HOME limpo, e a segunda execução não muda nada', async () => {
  const fs = await import('node:fs'); const os = await import('node:os');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'home-')); const env = {...process.env, HOME: home, USERPROFILE: home}; delete env.CLAUDE_CONFIG_DIR;
  const rodar = () => spawnSync(process.execPath, [path.join(skillDir, 'app/instalar.mjs')], {encoding: 'utf8', env});
  const a = rodar(); assert.equal(a.status, 0, a.stdout + a.stderr); assert.match(a.stdout, /INSTALADO skill/); assert.match(a.stdout, /PROXIMO .*\/audit-ui-design-system/);
  const alvo = path.join(home, '.claude', 'skills', 'audit-ui-design-system'); assert.equal(fs.realpathSync(alvo), fs.realpathSync(skillDir)); assert.ok(fs.existsSync(path.join(alvo, 'SKILL.md')));
  const b = rodar(); assert.equal(b.status, 0); assert.match(b.stdout, /OK skill/); assert.doesNotMatch(b.stdout, /INSTALANDO/);
});
