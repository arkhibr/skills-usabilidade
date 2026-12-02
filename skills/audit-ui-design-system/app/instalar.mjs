#!/usr/bin/env node
// Prepara o ambiente da skill: confere Node, npm, dependências, Chromium e Claude Code, e instala o que for instalável.
// Usa só módulos nativos do Node, porque roda antes de node_modules existir. Idempotente: com tudo pronto não instala nada.
// Uso: node app/instalar.mjs [--verificar]
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {prepararComando} from './plataforma.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEPENDENCIAS = ['playwright', '@babel/parser', 'postcss'];
const NODE_MINIMO = 24;
const ajuda = `Uso: node app/instalar.mjs [--verificar]
  --verificar  só confere, sem instalar nada
Saída, uma linha por item: OK | INSTALANDO | INSTALADO | FALTA <item> <como resolver>, e no fim PRONTO ou PENDENTE.
Instala dependências (npm ci --omit=dev --ignore-scripts) e o Chromium do Playwright, e registra a skill em ~/.claude/skills. Node.js e Claude Code não são instalados por aqui (os instaladores instalar-mac.command e instalar-windows.cmd instalam o Node.js).
Código de saída: 0 PRONTO, 2 PENDENTE.`;

const NOME_SKILL = 'audit-ui-design-system';

export async function verificarEInstalar({skillRoot, versaoNode, somenteVerificar = false, env = {}, existe, gravavel, caminhoChromium, executar, aoLinha = () => {}, home = '', realpath = f => f, criarPasta = () => {}, criarLink = () => {}}) {
  const linhas = []; let falta = false;
  const emitir = l => { linhas.push(l); aoLinha(l); };
  const faltou = (item, msg) => { falta = true; emitir(`FALTA ${item} ${msg}`); };
  const dependenciasFaltando = () => DEPENDENCIAS.filter(d => !existe(path.join(skillRoot, 'node_modules', d, 'package.json')));

  const major = Number(versaoNode.split('.')[0]);
  if (major >= NODE_MINIMO) emitir(`OK node ${versaoNode}`);
  else { faltou('node', `versao=${versaoNode} necessario=${NODE_MINIMO}+ Instale o Node.js ${NODE_MINIMO} (por exemplo, nvm install ${NODE_MINIMO}) e rode de novo.`); emitir('PENDENTE'); return {ok: false, linhas}; }

  if ((await executar('npm', ['--version'], {cwd: skillRoot})).code === 0) emitir('OK npm');
  else { faltou('npm', 'Instale o npm, que acompanha o Node.js, e rode de novo.'); emitir('PENDENTE'); return {ok: false, linhas}; }

  let faltando = dependenciasFaltando();
  if (!faltando.length) emitir('OK dependencias');
  else if (somenteVerificar) faltou('dependencias', `ausentes: ${faltando.join(', ')}. Rode node app/instalar.mjs.`);
  else if (!gravavel(skillRoot)) faltou('gravacao', `A pasta da skill não aceita escrita: ${skillRoot}. Copie a skill para uma pasta gravável e rode de novo.`);
  else {
    emitir('INSTALANDO dependencias');
    await executar('npm', ['ci', '--omit=dev', '--ignore-scripts', '--no-fund', '--no-audit'], {cwd: skillRoot});
    faltando = dependenciasFaltando();
    if (faltando.length) faltou('dependencias', `npm ci não concluiu, ausentes: ${faltando.join(', ')}. Confira a rede e rode de novo.`); else emitir('INSTALADO dependencias');
  }

  if (dependenciasFaltando().length) faltou('chromium', 'Depende das dependências, que não estão prontas.');
  else {
    const confere = async () => { const caminho = env.AUDIT_BROWSER_EXECUTABLE ?? await caminhoChromium(); return existe(caminho) ? caminho : null; };
    const atual = await confere();
    if (atual) emitir(`OK chromium ${atual}`);
    else if (somenteVerificar) faltou('chromium', 'Não encontrado. Rode node app/instalar.mjs.');
    else {
      emitir('INSTALANDO chromium');
      await executar(process.execPath, [path.join(skillRoot, 'node_modules', 'playwright', 'cli.js'), 'install', 'chromium'], {cwd: skillRoot});
      if (await confere()) emitir('INSTALADO chromium'); else faltou('chromium', 'O download não concluiu. Confira a rede e rode de novo.');
    }
  }

  if ((await executar(env.AUDIT_CLAUDE_BIN ?? 'claude', ['--version'], {cwd: skillRoot})).code === 0) emitir('OK claude');
  else faltou('claude', 'Claude Code não encontrado no PATH. Instale o Claude Code ou defina AUDIT_CLAUDE_BIN.');

  // Registro: o Claude Code só enxerga a skill em <config>/skills/<nome>. Instalada ali, já vale; fora dali, vira um link para esta pasta.
  const destino = path.join(env.CLAUDE_CONFIG_DIR ?? path.join(home, '.claude'), 'skills', NOME_SKILL);
  const partes = skillRoot.split(/[\\/]/); const jaInstalada = partes.at(-3) === '.claude' && partes.at(-2) === 'skills';
  if (jaInstalada) emitir(`OK skill ${skillRoot}`);
  else if (existe(destino)) {
    const real = realpath(destino);
    if (real === realpath(skillRoot)) emitir(`OK skill ${destino}`);
    else emitir(`AVISO skill Há outra cópia em ${destino} (aponta para ${real}), e é a que o Claude Code usa. Remova-a se quiser usar esta pasta.`);
  } else if (somenteVerificar) faltou('skill', `Não registrada em ${destino}. Rode node app/instalar.mjs.`);
  else {
    emitir('INSTALANDO skill');
    try { criarPasta(path.dirname(destino)); criarLink(skillRoot, destino); emitir(`INSTALADO skill ${destino}`); }
    catch (error) { faltou('skill', `Não foi possível criar o link (${error.message}). Crie à mão: ln -s "${skillRoot}" "${destino}" (no Windows, copie a pasta para ${destino}).`); }
  }
  if (!falta) emitir('PROXIMO Abra uma nova sessão do Claude Code e digite /audit-ui-design-system');

  emitir(falta ? 'PENDENTE' : 'PRONTO');
  return {ok: !falta, linhas};
}

const executarReal = (cmd, args, {cwd} = {}) => new Promise(resolve => {
  const p = prepararComando(cmd, args);
  const filho = spawn(p.command, p.args, {cwd, stdio: ['ignore', 'pipe', 'pipe'], shell: p.options.shell, windowsHide: p.options.windowsHide});
  const eco = c => String(c).split('\n').filter(Boolean).forEach(l => console.log(`  ${l}`));
  if (args[0] !== '--version') { filho.stdout.on('data', eco); filho.stderr.on('data', eco); }
  filho.on('error', () => resolve({code: 127})); filho.on('close', code => resolve({code}));
});

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const a = process.argv.slice(2);
  if (a.includes('--ajuda') || a.includes('--help')) { console.log(ajuda); process.exit(0); }
  const existeInclusiveLink = f => { try { fs.lstatSync(f); return true; } catch { return false; } };
  const r = await verificarEInstalar({skillRoot: RAIZ, versaoNode: process.versions.node, somenteVerificar: a.includes('--verificar'), env: process.env, home: os.homedir(),
    existe: f => fs.existsSync(f) || existeInclusiveLink(f), realpath: f => { try { return fs.realpathSync(f); } catch { return f; } },
    criarPasta: d => fs.mkdirSync(d, {recursive: true}), criarLink: (alvo, destino) => fs.symlinkSync(alvo, destino, process.platform === 'win32' ? 'junction' : 'dir'),
    gravavel: dir => { try { fs.accessSync(dir, fs.constants.W_OK); return true; } catch { return false; } },
    caminhoChromium: async () => (await import('playwright')).chromium.executablePath(), executar: executarReal, aoLinha: l => console.log(l)});
  process.exit(r.ok ? 0 : 2);
}
