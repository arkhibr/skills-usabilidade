import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {skillDir, tmp} from './fixtures.mjs';

const ler = f => fs.readFileSync(path.join(skillDir, f));
const texto = f => ler(f).toString('utf8');

test('windows: o duplo clique (.cmd) chama o PowerShell sem depender da política de execução, só com ASCII e fim de linha do Windows', () => {
  const t = texto('instalar-windows.cmd');
  assert.match(t, /-ExecutionPolicy Bypass/); assert.match(t, /%~dp0instalar-windows\.ps1/); assert.match(t, /%\*/); assert.match(t, /exit \/b %CODIGO%/);
  assert.ok(![...ler('instalar-windows.cmd')].some(b => b > 127), 'só ASCII'); assert.ok(!/(^|[^\r])\n/.test(t), 'CRLF');
});
test('windows: o .ps1 tem BOM UTF-8 e CRLF, para o PowerShell 5.1 ler os acentos', () => {
  const b = ler('instalar-windows.ps1'); assert.deepEqual([...b.subarray(0, 3)], [0xEF, 0xBB, 0xBF]); assert.ok(!/(^|[^\r])\n/.test(b.toString('utf8')), 'CRLF');
});
test('windows: o .ps1 baixa o Node portátil com checksum, sem winget nem administrador, copia a skill, roda o instalador e devolve o código de saída', () => {
  const t = texto('instalar-windows.ps1');
  for (const trecho of ['https://nodejs.org/dist/latest-v$NodeMinimo.x', 'SHASUMS256.txt', 'Get-FileHash', 'Expand-Archive', 'win-arm64', 'win-x64', '$env:LOCALAPPDATA', "'Path', 'User'", 'SetEnvironmentVariable', 'CLAUDE_CONFIG_DIR', 'Get-Command node', "'skills\\audit-ui-design-system'", "Join-Path $env:USERPROFILE '.claude'", 'robocopy', '/XD node_modules',
    'app\\instalar.mjs', '$LASTEXITCODE', 'exit $codigo', '[switch]$SemCopiar', '[switch]$Verificar', '--verificar', 'https://nodejs.org', 'Git for Windows', '/audit-ui-design-system'])
    assert.ok(t.includes(trecho), trecho);
  assert.doesNotMatch(t, /winget install/); assert.match(t, /checksum/i);
});
test('windows: a versão mínima do Node é a mesma no .ps1 e no instalar.mjs', () => {
  const ps = texto('instalar-windows.ps1').match(/\$NodeMinimo = (\d+)/)[1]; const js = texto('app/instalar.mjs').match(/NODE_MINIMO = (\d+)/)[1]; assert.equal(ps, js);
});
test('windows: o pacote leva os dois arquivos na raiz da skill', () => {
  const zip = path.join(tmp('win-zip-'), 's.zip'); const r = spawnSync('python3', [path.join(skillDir, 'scripts/package.py'), '--target', 'claude', '--output', zip], {encoding: 'utf8'}); assert.equal(r.status, 0, r.stderr);
  const nomes = spawnSync('python3', ['-c', 'import sys,zipfile;print("\\n".join(zipfile.ZipFile(sys.argv[1]).namelist()))', zip], {encoding: 'utf8'}).stdout.split('\n');
  for (const n of ['instalar-windows.cmd', 'instalar-windows.ps1']) assert.ok(nomes.includes('audit-ui-design-system/' + n), n);
});
test('windows: SKILL.md e o roteiro mandam usar o instalador do Windows', () => {
  for (const f of ['SKILL.md', 'references/conversa.md', 'references/app.md']) assert.match(texto(f), /instalar-windows\.cmd/, f);
});
const pwsh = spawnSync('pwsh', ['-NoProfile', '-Command', '$PSVersionTable.PSVersion.Major'], {encoding: 'utf8'}).status === 0;
test('windows: o .ps1 passa na análise de sintaxe do PowerShell', {skip: !pwsh}, () => {
  const arquivo = path.join(skillDir, 'instalar-windows.ps1');
  const r = spawnSync('pwsh', ['-NoProfile', '-Command', `$e = $null; [System.Management.Automation.Language.Parser]::ParseFile('${arquivo}', [ref]$null, [ref]$e) | Out-Null; if ($e.Count) { $e | ForEach-Object { $_.Message }; exit 1 }`], {encoding: 'utf8'});
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
