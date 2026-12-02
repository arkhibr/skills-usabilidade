import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
import {skillDir, tmp} from './fixtures.mjs';

const livre = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const ocupar = porta => new Promise(r => { const s = net.createServer().listen(porta, '127.0.0.1', () => r(s)); });

test('start: com a porta ocupada sobe na seguinte e imprime a URL real', async () => {
  const porta = await livre(); const ocupada = await ocupar(porta);
  const filho = spawn(process.execPath, [path.join(skillDir, 'app/start.mjs'), '--saida', tmp('app-start-'), '--porta', String(porta), '--sem-abrir'], {stdio: ['ignore', 'pipe', 'pipe']});
  try {
    const url = await new Promise((resolve, reject) => {
      let saida = ''; const t = setTimeout(() => reject(new Error('sem URL: ' + saida)), 30000);
      filho.stdout.on('data', c => { saida += c; const m = saida.match(/http:\/\/127\.0\.0\.1:(\d+)/); if (m) { clearTimeout(t); resolve(m[0]); } });
      filho.on('exit', code => reject(new Error(`saiu ${code}: ${saida}`)));
    });
    const p = Number(new URL(url).port); assert.ok(p > porta && p <= porta + 10, `porta ${p}`);
    assert.equal((await fetch(url + '/api/config')).status, 200);
  } finally { filho.kill(); ocupada.close(); }
});
test('start: porta e pasta de saída padrão não exigem argumentos e --ajuda sai com 0', () => {
  const r = spawnSync(process.execPath, [path.join(skillDir, 'app/start.mjs'), '--ajuda'], {encoding: 'utf8'});
  assert.equal(r.status, 0); assert.match(r.stdout, /--saida/); assert.match(r.stdout, /avaliacoes-heuristicas/);
});
test('package.json: npm start existe e npm test cobre scripts e app', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(skillDir, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.start, 'node app/start.mjs');
  assert.match(pkg.scripts.test, /scripts\/test\/\*\.test\.mjs/); assert.match(pkg.scripts.test, /app\/test\/\*\.test\.mjs/);
});
test('package.py: o ZIP leva app/ sem os testes e sem node_modules', () => {
  const dir = tmp('app-zip-'); const zip = path.join(dir, 'skill.zip');
  const r = spawnSync('python3', [path.join(skillDir, 'scripts/package.py'), '--target', 'claude', '--output', zip], {encoding: 'utf8'}); assert.equal(r.status, 0, r.stderr);
  const nomes = spawnSync('python3', ['-c', 'import sys,zipfile;print("\\n".join(zipfile.ZipFile(sys.argv[1]).namelist()))', zip], {encoding: 'utf8'}).stdout.split('\n');
  for (const n of ['app/server.mjs', 'app/pipeline.mjs', 'app/public/index.html', 'app/conteudo/como-funciona.html', 'references/app.md']) assert.ok(nomes.includes('audit-ui-design-system/' + n), n);
  assert.ok(!nomes.some(n => n.includes('/app/test/') || n.includes('node_modules')));
});
