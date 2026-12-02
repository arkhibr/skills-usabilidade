import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {prepararComando, encerrarArvore, comandoAbrir, padraoPermissaoDir} from '../plataforma.mjs';
import {repositorioValido} from '../pedido.mjs';
import {skillDir} from './fixtures.mjs';

const NODE_WIN = 'C:\\Program Files\\nodejs\\node.exe';

test('plataforma: no Linux e no macOS o comando segue como está, em grupo próprio de processos', () => {
  for (const plat of ['linux', 'darwin']) {
    const c = prepararComando('npm', ['ci'], plat, '/usr/bin/node');
    assert.deepEqual([c.command, c.args, c.options.shell, c.options.detached], ['npm', ['ci'], false, true]);
  }
});
test('plataforma: no Windows npm e claude vão por shell (npm.cmd), o node não, e nada abre janela nem usa detached', () => {
  const npm = prepararComando('npm', ['ci', '--ignore-scripts'], 'win32', NODE_WIN);
  assert.deepEqual([npm.command, npm.options.shell, npm.options.detached, npm.options.windowsHide], ['npm', true, false, true]);
  const node = prepararComando(NODE_WIN, ['app\\run.mjs'], 'win32', NODE_WIN);
  assert.deepEqual([node.command, node.options.shell, node.options.windowsHide], [NODE_WIN, false, true]);
  const claude = prepararComando('C:\\Users\\Ana Maria\\.local\\bin\\claude.exe', ['-p'], 'win32', NODE_WIN);
  assert.equal(claude.command, '"C:\\Users\\Ana Maria\\.local\\bin\\claude.exe"'); assert.equal(claude.options.shell, true);
  const q = prepararComando('claude', ['-p', '--add-dir', 'C:\\Users\\Ana Maria\\x', 'Write(//c/x/**)', '--tools', 'Read'], 'win32', NODE_WIN);
  assert.deepEqual(q.args, ['-p', '--add-dir', '"C:\\Users\\Ana Maria\\x"', '"Write(//c/x/**)"', '--tools', 'Read']);
  assert.deepEqual(prepararComando(NODE_WIN, ['a b'], 'win32', NODE_WIN).args, ['a b']);
});
test('plataforma: encerrarArvore usa taskkill /T /F no Windows e o grupo de processos nos demais', () => {
  const chamadas = [];
  encerrarArvore(123, 'win32', {taskkill: a => chamadas.push(['taskkill', a]), matar: (...a) => chamadas.push(['kill', a])});
  assert.deepEqual(chamadas, [['taskkill', ['/pid', '123', '/T', '/F']]]);
  chamadas.length = 0; encerrarArvore(123, 'linux', {taskkill: a => chamadas.push(['taskkill', a]), matar: (...a) => chamadas.push(['kill', a])});
  assert.deepEqual(chamadas, [['kill', [-123, 'SIGTERM']]]);
  assert.doesNotThrow(() => encerrarArvore(1, 'linux', {taskkill() {}, matar() { throw new Error('ESRCH'); }}));
});
test('plataforma: comandoAbrir escolhe open, start ou xdg-open conforme o sistema', () => {
  assert.deepEqual(comandoAbrir('http://127.0.0.1:3737', 'darwin'), {command: 'open', args: ['http://127.0.0.1:3737']});
  assert.deepEqual(comandoAbrir('http://127.0.0.1:3737', 'win32'), {command: 'cmd', args: ['/c', 'start', '', 'http://127.0.0.1:3737']});
  assert.deepEqual(comandoAbrir('http://127.0.0.1:3737', 'linux'), {command: 'xdg-open', args: ['http://127.0.0.1:3737']});
});
test('plataforma: padraoPermissaoDir converte caminho do Windows para o formato POSIX da regra', () => {
  assert.equal(padraoPermissaoDir('/Users/ana/skill', 'darwin'), '//Users/ana/skill/**');
  assert.equal(padraoPermissaoDir('C:\\Users\\ana\\skill', 'win32'), '//c/Users/ana/skill/**');
  assert.equal(padraoPermissaoDir('D:\\Dados\\x y\\', 'win32'), '//d/Dados/x y/**');
});
test('pedido: repositório local aceita caminho absoluto do Windows e recusa o que o git leria como opção', () => {
  for (const ok of ['C:\\repos\\portal', 'D:/repos/portal', '\\\\servidor\\repos\\portal', '/home/ana/portal']) assert.equal(repositorioValido(ok), true, ok);
  for (const ruim of ['--upload-pack=x', 'repos\\portal', 'C:repos', 'ftp://x/y']) assert.equal(repositorioValido(ruim), false, ruim);
});
test('plataforma: o roteiro usa comando que roda em qualquer sistema para liberar o login', () => {
  const t = fs.readFileSync(path.join(skillDir, 'references/conversa.md'), 'utf8');
  assert.match(t, /run\.mjs --sinal /); assert.doesNotMatch(t, /\btouch\b/);
  const dir = fs.mkdtempSync(path.join(skillDir, '..', 'sinal-')); const alvo = path.join(dir, 'login-x.pronto');
  try { const r = spawnSync(process.execPath, [path.join(skillDir, 'app/run.mjs'), '--sinal', alvo], {encoding: 'utf8'}); assert.equal(r.status, 0, r.stderr); assert.ok(fs.existsSync(alvo)); } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});
