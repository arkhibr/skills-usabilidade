import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {runNode, runClaude, resumirLinhaClaude} from '../proc.mjs';

const fake = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fake-claude.mjs');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'app-proc-'));
const script = (body) => { const f = path.join(tmp(), 's.mjs'); fs.writeFileSync(f, body); return f; };

test('proc: runNode chama onLine por linha, na ordem, e devolve code 0', async () => {
  const lines = [];
  const r = await runNode(script("console.log('a'); console.log('b');"), [], {onLine: l => lines.push(l)});
  assert.equal(r.code, 0); assert.deepEqual(lines, ['a', 'b']);
});
test('proc: runNode devolve code 1 e stderr quando o script falha', async () => {
  const r = await runNode(script("console.error('quebrou'); process.exit(1);"), [], {onLine() {}});
  assert.equal(r.code, 1); assert.match(r.stderr, /quebrou/);
});
test('proc: runNode junta linha parcial até o \\n', async () => {
  const lines = [];
  await runNode(script("process.stdout.write('meio'); setTimeout(() => process.stdout.write('-fim\\n'), 50);"), [], {onLine: l => lines.push(l)});
  assert.deepEqual(lines, ['meio-fim']);
});
test('proc: runNode encerra o filho e os netos quando o sinal é abortado', async () => {
  const pidFile = path.join(tmp(), 'neto.pid');
  const s = script(`import {spawn} from 'node:child_process'; import fs from 'node:fs';
    const neto = spawn(process.execPath, ['-e', 'setTimeout(()=>{}, 30000)'], {stdio: 'ignore'}); fs.writeFileSync(${JSON.stringify(pidFile)}, String(neto.pid)); setTimeout(()=>{}, 30000);`);
  const ac = new AbortController();
  const espera = setInterval(() => { if (fs.existsSync(pidFile)) { clearInterval(espera); ac.abort(); } }, 20);
  const t0 = Date.now(); const r = await runNode(s, [], {onLine() {}, signal: ac.signal});
  assert.ok(Date.now() - t0 < 3000); assert.notEqual(r.code, 0);
  await new Promise(r => setTimeout(r, 200));
  const neto = Number(fs.readFileSync(pidFile, 'utf8'));
  assert.throws(() => process.kill(neto, 0), /ESRCH/);
});
test('proc: runClaude grava o arquivo pedido, a transcrição e passa as ferramentas restritas', async () => {
  const dir = tmp(); const out = path.join(dir, 'saida.json'); const logFile = path.join(dir, 'log', 'recon.log');
  process.env.FAKE_CLAUDE_WRITE = JSON.stringify({[out]: {ok: true}});
  try {
    const r = await runClaude({prompt: 'faça X', cwd: dir, addDirs: [dir, '/tmp/outro'], logFile, onLine() {}, bin: fake});
    assert.equal(r.code, 0); assert.deepEqual(JSON.parse(fs.readFileSync(out, 'utf8')), {ok: true});
    const log = fs.readFileSync(logFile, 'utf8');
    const sys = JSON.parse(log.split('\n')[0]);
    assert.equal(sys.prompt, 'faça X');
    const a = sys.args; const i = a.indexOf('--tools');
    assert.deepEqual(a.slice(i + 1, i + 5), ['Read', 'Write', 'Glob', 'Grep']);
    assert.equal(a[a.indexOf('--disallowedTools') + 1], 'Bash');
    assert.ok(a.includes('--strict-mcp-config'));
    assert.ok(a.includes('-p') && a.includes('--add-dir') && a.includes('/tmp/outro') && a.includes('stream-json'));
    assert.ok(!a.slice(0, a.indexOf('--disallowedTools')).some(x => /bash/i.test(x)));
    assert.match(r.text, /feito/);
  } finally { delete process.env.FAKE_CLAUDE_WRITE; }
});
test('proc: runClaude com binário inexistente rejeita citando claude e PATH', async () => {
  const dir = tmp();
  await assert.rejects(runClaude({prompt: 'x', cwd: dir, addDirs: [], logFile: path.join(dir, 'l.log'), onLine() {}, bin: '/nao/existe/claude'}), /claude.*PATH|PATH.*claude/s);
});

const j = o => JSON.stringify(o);
test('proc: resumirLinhaClaude mostra texto e ferramenta, descarta ruído e repassa linha que não é JSON', () => {
  assert.equal(resumirLinhaClaude(j({type: 'assistant', message: {content: [{type: 'text', text: 'Gravei os arquivos.'}]}})), 'Claude: Gravei os arquivos.');
  assert.equal(resumirLinhaClaude(j({type: 'assistant', message: {content: [{type: 'tool_use', name: 'Write', input: {file_path: '/x/targets.json', content: '...'}}]}})), 'Ferramenta Write: /x/targets.json');
  assert.equal(resumirLinhaClaude(j({type: 'assistant', message: {content: [{type: 'tool_use', name: 'Grep', input: {pattern: 'h1'}}]}})), 'Ferramenta Grep: h1');
  for (const ruido of [{type: 'system', subtype: 'thinking_tokens'}, {type: 'rate_limit_event'}, {type: 'user', message: {content: []}}, {type: 'assistant', message: {content: [{type: 'thinking', thinking: ''}]}}, {type: 'result', result: 'ok'}])
    assert.equal(resumirLinhaClaude(j(ruido)), null);
  assert.equal(resumirLinhaClaude('erro puro do processo'), 'erro puro do processo');
  assert.equal(resumirLinhaClaude(j({type: 'assistant', message: {content: [{type: 'text', text: 'a'.repeat(500)}]}})).length, 'Claude: '.length + 300);
});
test('proc: runClaude entrega onLine só linhas resumidas e mantém o JSON bruto no arquivo de registro', async () => {
  const dir = tmp(); const logFile = path.join(dir, 'l.log'); const vistas = [];
  await runClaude({prompt: 'x', cwd: dir, addDirs: [dir], logFile, onLine: l => vistas.push(l), bin: fake});
  assert.ok(vistas.every(l => !l.startsWith('{"type"'))); assert.match(fs.readFileSync(logFile, 'utf8'), /"type":"result"/);
});

test('proc: runClaude nega escrita nos diretórios só de leitura e libera leitura', async () => {
  const dir = tmp(); const ro = path.join(dir, 'skill');
  await runClaude({prompt: 'x', cwd: dir, addDirs: [dir], readOnlyDirs: [ro], logFile: path.join(dir, 'l.log'), onLine() {}, bin: fake});
  const sys = JSON.parse(fs.readFileSync(path.join(dir, 'l.log'), 'utf8').split('\n')[0]); const a = sys.args;
  assert.ok(a.includes(`Write(//${ro.replace(/^\//, '')}/**)`)); assert.ok(a.includes(`Edit(//${ro.replace(/^\//, '')}/**)`));
  assert.equal(a.filter(x => x === '--add-dir').length, 2); assert.ok(a.includes(ro));
});
