// Processos filhos com log por linha e cancelamento do grupo inteiro (inclui o Chromium aberto pelo login).
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {skillRoot} from '../scripts/core.mjs';
import {prepararComando, encerrarArvore, padraoPermissaoDir} from './plataforma.mjs';

function linhas(onLine, stream) {
  let resto = '';
  return {
    push(chunk) { resto += chunk; const partes = resto.split('\n'); resto = partes.pop(); for (const l of partes) onLine(l, stream); },
    flush() { if (resto) onLine(resto, stream); resto = ''; }
  };
}

function run(command, args, {cwd, env, onLine = () => {}, signal, stdin} = {}) {
  return new Promise((resolve, reject) => {
    const preparado = prepararComando(command, args);
    const child = spawn(preparado.command, preparado.args, {cwd, env: {...process.env, ...env}, ...preparado.options, stdio: [stdin == null ? 'ignore' : 'pipe', 'pipe', 'pipe']});
    let stdout = ''; let stderr = '';
    const out = linhas(onLine, 'out'); const err = linhas(onLine, 'err');
    child.stdout.setEncoding('utf8').on('data', c => { stdout += c; out.push(c); });
    child.stderr.setEncoding('utf8').on('data', c => { stderr += c; err.push(c); });
    const abort = () => encerrarArvore(child.pid);
    if (signal) { if (signal.aborted) abort(); else signal.addEventListener('abort', abort, {once: true}); }
    child.on('error', reject);
    child.on('close', code => { signal?.removeEventListener('abort', abort); out.flush(); err.flush(); resolve({code, stdout, stderr}); });
    if (stdin != null) child.stdin.end(stdin);
  });
}

export function runNode(script, args, opts = {}) {
  const file = path.isAbsolute(script) ? script : path.join(skillRoot, script);
  return run(process.execPath, [file, ...args], opts);
}

export async function runClaude({prompt, cwd, addDirs, readOnlyDirs = [], logFile, onLine = () => {}, signal, bin}) {
  const command = bin ?? process.env.AUDIT_CLAUDE_BIN ?? 'claude';
  fs.mkdirSync(path.dirname(logFile), {recursive: true});
  const log = fs.createWriteStream(logFile);
  // O prompt vai por stdin: --allowedTools e --add-dir aceitam vários valores e engoliriam um argumento posicional.
  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--tools', 'Read', 'Write', 'Glob', 'Grep', '--disallowedTools', 'Bash', ...readOnlyDirs.flatMap(d => { const alvo = padraoPermissaoDir(d); return [`Write(${alvo})`, `Edit(${alvo})`]; }), '--strict-mcp-config', '--allowedTools', 'Read', 'Write', 'Glob', 'Grep', ...[...addDirs, ...readOnlyDirs].flatMap(d => ['--add-dir', d])];
  try {
    const r = await run(command, args, {cwd, signal, stdin: prompt, onLine: (l, s) => { log.write(l + '\n'); const resumo = resumirLinhaClaude(l); if (resumo !== null) onLine(resumo, s); }});
    return {code: r.code, text: textoFinal(r.stdout)};
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error(`Binário claude não encontrado (${command}). Instale o Claude Code e confira o PATH.`);
    throw error;
  } finally { await new Promise(r => log.end(r)); }
}
function textoFinal(stdout) {
  for (const l of stdout.trim().split('\n').reverse()) { try { const j = JSON.parse(l); if (j.type === 'result') return String(j.result ?? ''); } catch { /* linha não JSON */ } }
  return '';
}

export const runCommand = run;

// O registro da tela recebe uma linha legível por evento do stream-json; o JSON bruto fica só no arquivo de registro.
export function resumirLinhaClaude(linha) {
  let evento;
  try { evento = JSON.parse(linha); } catch { return linha; }
  if (evento?.type !== 'assistant') return null;
  for (const parte of evento.message?.content ?? []) {
    if (parte.type === 'text' && parte.text?.trim()) return 'Claude: ' + parte.text.trim().replace(/\s+/g, ' ').slice(0, 300);
    if (parte.type === 'tool_use') return `Ferramenta ${parte.name}: ${parte.input?.file_path ?? parte.input?.pattern ?? parte.input?.path ?? ''}`.trimEnd();
  }
  return null;
}
