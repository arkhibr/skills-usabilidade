#!/usr/bin/env node
// Ponto de entrada do app local: node app/start.mjs [--saida <pasta>] [--porta <n>] [--sem-abrir]
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {startServer} from './server.mjs';
import {comandoAbrir} from './plataforma.mjs';
import {skillRoot} from '../scripts/core.mjs';

const PADRAO = path.join(os.homedir(), 'avaliacoes-heuristicas');
const ajuda = `Uso: node app/start.mjs [--saida <pasta>] [--porta <n>] [--sem-abrir]
  --saida      pasta onde ficam as avaliações e o index.html da lista (padrão ${PADRAO})
  --porta      porta inicial em 127.0.0.1 (padrão 3737; se ocupada, tenta as 10 seguintes)
  --sem-abrir  não abre o navegador
Requisitos: Node.js 24, Chromium do Playwright e Claude Code instalado e com login.`;

function lerArgs(argv) {
  const args = {saida: PADRAO, porta: 3737, abrir: true};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--ajuda' || a === '--help') args.ajuda = true;
    else if (a === '--sem-abrir') args.abrir = false;
    else if (a === '--saida' || a === '--porta') { if (!argv[i + 1]) throw new Error(`Opção sem valor: ${a}`); args[a.slice(2)] = argv[++i]; }
    else throw new Error(`Opção desconhecida: ${a}`);
  }
  args.porta = Number(args.porta);
  if (!Number.isInteger(args.porta) || args.porta < 1 || args.porta > 65525) throw new Error('--porta precisa ser um inteiro entre 1 e 65525.');
  args.saida = path.resolve(args.saida.replace(/^~(?=\/|$)/, os.homedir()));
  return args;
}

try {
  const args = lerArgs(process.argv.slice(2));
  if (args.ajuda) { console.log(ajuda); process.exit(0); }
  let servidor;
  for (let porta = args.porta; porta <= args.porta + 10 && !servidor; porta++) {
    try { servidor = await startServer({outRoot: args.saida, skillDir: skillRoot, port: porta}); }
    catch (error) { if (error.code !== 'EADDRINUSE') throw error; }
  }
  if (!servidor) throw new Error(`Nenhuma porta livre entre ${args.porta} e ${args.porta + 10}.`);
  console.log(`Avaliação heurística em ${servidor.url}`);
  console.log(`Resultados em ${args.saida}`);
  if (args.abrir) { const a = comandoAbrir(servidor.url); spawn(a.command, a.args, {stdio: 'ignore', detached: true, windowsHide: true}).on('error', () => {}).unref(); }
  for (const sinal of ['SIGINT', 'SIGTERM']) process.on(sinal, async () => { await servidor.close(); process.exit(0); });
} catch (error) { console.error(error.message); process.exit(1); }
