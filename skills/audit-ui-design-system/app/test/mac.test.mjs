import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {skillDir, tmp} from './fixtures.mjs';

const arquivo = path.join(skillDir, 'instalar-mac.command');
const texto = () => fs.readFileSync(arquivo, 'utf8');
const simular = (env = {}, args = ['--simular']) => spawnSync('/bin/bash', [arquivo, ...args], {encoding: 'utf8', env: {PATH: process.env.PATH, ...env}});

test('mac: o instalador existe, é executável, usa bash estrito e passa na análise de sintaxe', () => {
  assert.ok(fs.existsSync(arquivo)); assert.ok(fs.statSync(arquivo).mode & 0o100, 'executável'); assert.match(texto(), /^#!\/bin\/bash\n/); assert.match(texto(), /^set -euo pipefail$/m);
  const r = spawnSync('/bin/bash', ['-n', arquivo], {encoding: 'utf8'}); assert.equal(r.status, 0, r.stderr);
});
test('mac: baixa o Node oficial com verificação de checksum, sem administrador nem Homebrew', () => {
  const t = texto();
  for (const trecho of ['https://nodejs.org/dist/latest-v${NODE_MAJOR}.x', 'SHASUMS256.txt', 'shasum -a 256', 'darwin-$ARQ.tar.gz', 'uname -m', 'arm64', 'x86_64', '.audit-ui-design-system/node', 'tar -xzf'])
    assert.ok(t.includes(trecho), trecho);
  assert.doesNotMatch(t, /\bsudo\b/); assert.doesNotMatch(t, /brew install/);
  assert.match(t, /checksum/i);
});
test('mac: copia a skill para ~/.claude/skills sem node_modules, roda o instalar.mjs e põe o Node no PATH sem duplicar', () => {
  const t = texto();
  for (const trecho of ['$CONFIG/skills/$NAME', 'rsync -a', '--exclude node_modules', '--exclude .git', 'app/instalar.mjs', '.zprofile', '.zshrc', 'grep -q', 'CLAUDE_CONFIG_DIR', 'xattr -dr com.apple.quarantine'].map(x => x.replace('$NAME', '$NOME')))
    assert.ok(t.includes(trecho), trecho);
});
test('mac: --simular com Node novo mostra o plano sem baixar nem copiar nada', () => {
  const home = tmp('home-mac-'); const r = simular({HOME: home}); assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^NODE ok 2\d\.\d+\.\d+/m); assert.match(r.stdout, new RegExp(`^SKILL copiar .* para ${home.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/.claude/skills/audit-ui-design-system`, 'm'));
  assert.match(r.stdout, /^EXECUTAR node app\/instalar\.mjs/m); assert.ok(!fs.existsSync(path.join(home, '.claude')), 'nada foi criado');
});
test('mac: --simular sem Node mostra o download da arquitetura certa e a linha do PATH', () => {
  const home = tmp('home-mac-'); const r = simular({HOME: home, PATH: '/usr/bin:/bin:/usr/sbin:/sbin'}); assert.equal(r.status, 0, r.stderr);
  const arq = os.arch() === 'arm64' ? 'arm64' : 'x64'; assert.match(r.stdout, new RegExp(`^NODE baixar darwin-${arq} para ${home.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/.audit-ui-design-system/node`, 'm'));
  assert.match(r.stdout, /^PATH adicionar .*\.audit-ui-design-system\/node\/bin em .*\.zprofile/m); assert.ok(!fs.existsSync(path.join(home, '.audit-ui-design-system')));
});
test('mac: --simular reconhece a skill já instalada no destino', () => {
  const home = tmp('home-mac-'); const dest = path.join(home, '.claude', 'skills', 'audit-ui-design-system'); fs.mkdirSync(path.dirname(dest), {recursive: true}); fs.symlinkSync(skillDir, dest);
  assert.match(simular({HOME: home}).stdout, /^SKILL ja-instalada /m);
});
test('mac: argumento desconhecido falha com mensagem e --ajuda sai com 0', () => {
  const env = {HOME: tmp('home-mac-')}; assert.equal(simular(env, ['--xyz']).status, 1); assert.match(simular(env, ['--xyz']).stderr, /desconhecid/i);
  const h = simular(env, ['--ajuda']); assert.equal(h.status, 0); assert.match(h.stdout, /--simular/); assert.match(h.stdout, /--verificar/);
});
test('mac: o pacote leva o instalador com permissão de execução', () => {
  const zip = path.join(tmp('mac-zip-'), 's.zip'); const r = spawnSync('python3', [path.join(skillDir, 'scripts/package.py'), '--target', 'claude', '--output', zip], {encoding: 'utf8'}); assert.equal(r.status, 0, r.stderr);
  const modo = spawnSync('python3', ['-c', 'import sys,zipfile;i=zipfile.ZipFile(sys.argv[1]).getinfo("audit-ui-design-system/instalar-mac.command");print(oct((i.external_attr>>16)&0o777))', zip], {encoding: 'utf8'}).stdout.trim();
  assert.equal(modo, '0o755');
});
test('mac: SKILL.md, o roteiro e app.md apontam para o instalador do Mac', () => {
  for (const f of ['SKILL.md', 'references/conversa.md', 'references/app.md']) assert.match(fs.readFileSync(path.join(skillDir, f), 'utf8'), /instalar-mac\.command/, f);
});
