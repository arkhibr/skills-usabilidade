#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {assert, assertOutsideSkill, readJSON, validateTargets} from './core.mjs';
import {executeStep} from './audit.mjs';

const help = `Gravar o estado de sessão (storageState) de um perfil de usuário. Node >=24.
  node scripts/login.mjs --targets telas.json --profile gestor --out ~/sessoes/gestor.json
  Sem login.steps no perfil: abre um Chromium visível na login.url e espera a URL casar com successURL (até 10 minutos).
  Com login.steps: executa os passos sem navegador visível; valores secretos vêm de variáveis de ambiente (valueFromEnv).
  A saída deve ficar fora da pasta da skill e da pasta de resultados.`;
const WAIT_MS = 10 * 60 * 1000;

export function parseLoginArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    assert(argv[i].startsWith('--'), 'Argumento inválido: ' + argv[i]);
    const key = argv[i].slice(2);
    if (key === 'help') {args.help = true; continue;}
    assert(['targets', 'profile', 'out'].includes(key), 'Opção desconhecida: ' + key);
    assert(argv[i + 1] && !argv[i + 1].startsWith('--'), 'Opção sem valor: ' + key);
    args[key] = argv[++i];
  }
  if (!args.help) for (const key of ['targets', 'profile', 'out']) assert(args[key], 'Falta --' + key);
  return args;
}
export function resolveProfile(args) {
  const file = path.resolve(args.targets);
  const config = validateTargets(readJSON(file), path.dirname(file));
  const profile = (config.profiles ?? []).find(p => p.id === args.profile);
  assert(profile, `Perfil não declarado em profiles: ${args.profile}`);
  assert(profile.login, `Perfil ${profile.id} não declara login (url, successURL e, opcionalmente, steps).`);
  const out = path.resolve(args.out);
  assertOutsideSkill(out, '--out');
  return {profile, out, config};
}
function matcher(successURL) {
  const pattern = new RegExp(successURL);
  return url => pattern.test(url);
}
export async function recordSession({profile, out, config}) {
  const launch = {...(process.env.AUDIT_BROWSER_EXECUTABLE ? {executablePath: process.env.AUDIT_BROWSER_EXECUTABLE} : {}),
    ...(process.env.AUDIT_BROWSER_ARGS ? {args: JSON.parse(process.env.AUDIT_BROWSER_ARGS)} : {})};
  const steps = profile.login.steps ?? [];
  const browser = await chromium.launch({headless: steps.length > 0, ...launch});
  try {
    const context = await browser.newContext({locale: config.locale ?? 'pt-BR'});
    const page = await context.newPage();
    await page.goto(profile.login.url, {waitUntil: 'domcontentloaded'});
    const timeout = steps.length ? (config.timeoutMs ?? 10000) : WAIT_MS;
    for (const step of steps) await executeStep(page, step, timeout);
    const success = matcher(profile.login.successURL);
    await page.waitForURL(url => success(url.href), {timeout});
    fs.mkdirSync(path.dirname(out), {recursive: true});
    await context.storageState({path: out});
    fs.chmodSync(out, 0o600);
  } finally {await browser.close();}
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = parseLoginArgs(process.argv.slice(2));
    if (args.help) console.log(help);
    else {
      const resolved = resolveProfile(args);
      if (!resolved.profile.login.steps?.length) console.log('Conclua o login na janela aberta. Aguardando até 10 minutos.');
      await recordSession(resolved);
      console.log(`Sessão do perfil ${resolved.profile.id} gravada em ${resolved.out}. Não versione nem copie este arquivo para a pasta de resultados.`);
    }
  } catch (error) {console.error('Login não concluído: ' + error.message); process.exitCode = 1;}
}
