#!/usr/bin/env node
// Login manual assistido: abre um navegador visível, a pessoa entra do jeito que quiser (usuário e senha, SSO, segundo fator)
// e clica em "Concluí o login" na tela do app, que cria o arquivo de sinal. Nenhuma credencial passa pelo app.
// Uso: node app/login-manual.mjs --url <página de login> --out <sessao.json> --sinal <arquivo> [--prazo-ms n]
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright';
import {assert, assertOutsideSkill} from '../scripts/core.mjs';

const PRAZO_PADRAO_MS = 15 * 60 * 1000;
function lerArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 2) { assert(argv[i].startsWith('--') && argv[i + 1] !== undefined, `Argumento inválido: ${argv[i]}`); args[argv[i].slice(2)] = argv[i + 1]; }
  for (const k of ['url', 'out', 'sinal']) assert(args[k], `Falta --${k}`);
  args.prazo = Number(args['prazo-ms'] ?? PRAZO_PADRAO_MS);
  return args;
}
async function esperarSinal(arquivo, prazo) {
  const fim = Date.now() + prazo;
  while (!fs.existsSync(arquivo)) {
    if (Date.now() > fim) throw new Error('Tempo esgotado esperando o login.');
    await new Promise(r => setTimeout(r, 300));
  }
}
try {
  const args = lerArgs(process.argv.slice(2));
  const out = path.resolve(args.out); assertOutsideSkill(out, '--out');
  const launch = {...(process.env.AUDIT_BROWSER_EXECUTABLE ? {executablePath: process.env.AUDIT_BROWSER_EXECUTABLE} : {}),
    ...(process.env.AUDIT_BROWSER_ARGS ? {args: JSON.parse(process.env.AUDIT_BROWSER_ARGS)} : {})};
  const browser = await chromium.launch({headless: process.env.AUDIT_LOGIN_HEADLESS === '1', ...launch});
  try {
    const context = await browser.newContext({locale: 'pt-BR'});
    const page = await context.newPage();
    await page.goto(args.url, {waitUntil: 'domcontentloaded'});
    console.log('Entre na janela que abriu e depois clique em "Concluí o login" na tela do app.');
    await esperarSinal(path.resolve(args.sinal), args.prazo);
    fs.mkdirSync(path.dirname(out), {recursive: true});
    await context.storageState({path: out}); fs.chmodSync(out, 0o600);
  } finally { await browser.close(); }
  console.log(`Sessão gravada em ${out}. Não copie este arquivo para a pasta de resultados.`);
} catch (error) { console.error('Login não concluído: ' + error.message); process.exitCode = 1; }
