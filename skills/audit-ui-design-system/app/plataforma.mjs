// Diferenças entre sistemas operacionais num lugar só: como iniciar e encerrar processos, abrir o navegador e escrever caminhos em regras.
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const ESPECIAL_CMD = /[\s"&|<>^()%!]/;
const aspas = a => (ESPECIAL_CMD.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);

// No Windows, npm e claude são .cmd ou .exe e precisam de shell; o node não. Nada abre janela, e não há grupo de processos (detached).
export function prepararComando(command, args, plataforma = process.platform, execPath = process.execPath) {
  if (plataforma !== 'win32') return {command, args, options: {shell: false, detached: true}};
  const shell = command !== execPath;
  return {command: shell && /\s/.test(command) ? `"${command}"` : command, args: shell ? args.map(aspas) : args, options: {shell, detached: false, windowsHide: true}};
}

// Encerra o processo e os filhos dele: taskkill /T no Windows, grupo de processos nos demais.
export function encerrarArvore(pid, plataforma = process.platform, {taskkill = a => spawnSync('taskkill', a, {windowsHide: true}), matar = (...a) => process.kill(...a)} = {}) {
  if (plataforma === 'win32') { taskkill(['/pid', String(pid), '/T', '/F']); return; }
  try { matar(-pid, 'SIGTERM'); } catch { /* grupo já encerrado */ }
}

export function comandoAbrir(url, plataforma = process.platform) {
  if (plataforma === 'darwin') return {command: 'open', args: [url]};
  if (plataforma === 'win32') return {command: 'cmd', args: ['/c', 'start', '', url]};
  return {command: 'xdg-open', args: [url]};
}

// Regra de permissão do Claude Code: // marca caminho absoluto, no formato POSIX (C:\\Users\\x vira //c/Users/x).
export function padraoPermissaoDir(dir, plataforma = process.platform) {
  if (plataforma === 'win32') {
    const posix = dir.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`).replace(/\/+$/, '');
    return `//${posix.replace(/^\//, '')}/**`;
  }
  return `//${path.resolve(dir).replace(/^\//, '')}/**`;
}
