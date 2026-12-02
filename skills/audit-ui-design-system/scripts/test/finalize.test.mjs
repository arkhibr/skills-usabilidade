import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {finalizeFindings, writeJSON, readJSON} from '../core.mjs';

const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../finalize.mjs');
const run = args => spawnSync('node', [script, ...args], {encoding: 'utf8'});
function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fin-'));
  const col = path.join(dir, 'coleta'); fs.mkdirSync(path.join(col, 'screens'), {recursive: true}); fs.mkdirSync(path.join(col, 'snapshots'));
  fs.writeFileSync(path.join(col, 'screens/x.png'), 'png'); writeJSON(path.join(col, 'snapshots/x.json'), {elements: [{id: 'e1', role: 'link', selector: '.nav', box: {x: 5, y: 40, width: 120, height: 30}}]});
  const raw = [{category: 'design-system', rule: 'ds-token-literal', status: 'confirmed', severity: 'serious', title: 'Cor fora dos tokens', component: 'btn', screen: 'home', state: 'initial', profile: 'anonimo', viewport: '1366x768', selector: '.b', recommendation: 'Ajustar'}];
  const audit = {schemaVersion: '1.0', generatedAt: '2026-10-25T00:00:00Z', designSystem: {name: 'DS', sources: [], catalogComplete: true}, signatures: {}, configuration: {}, inventory: {},
    sourceIndex: {consumers: {btn: ['a.css']}}, consistency: {groups: []}, ...finalizeFindings(raw, null), groups: [], designSystemReview: [], warnings: [], limitations: [],
    coverage: [{screen: 'home', state: 'initial', profile: 'anonimo', viewport: '1366x768', kind: 'screen', module: 'Início', status: 'evaluated', screenshot: 'screens/x.png', snapshot: 'snapshots/x.json'}]};
  writeJSON(path.join(col, 'audit.json'), audit);
  const text = 'texto com mais de vinte caracteres';
  const review = [{title: text, observed: text, interpretation: text, heuristicRationale: text, proposal: text, validation: text, learning: text, heuristic: 4, usabilitySeverity: 'medio', alternatives: ['outra opção'],
    screen: 'home', state: 'initial', profile: 'anonimo', viewport: '1366x768', region: {selector: '.nav'}}];
  writeJSON(path.join(dir, 'parecer.json'), review);
  writeJSON(path.join(dir, 'loc.json'), [{findingId: audit.findings[0].id, sourceLocation: 'src/a.css:10'}]);
  return {dir, col, audit};
}
test('finaliza com parecer e localizações e gera os arquivos', () => {
  const {dir, col} = fixture(); const out = path.join(dir, 'final');
  const r = run(['--input', path.join(col, 'audit.json'), '--review', path.join(dir, 'parecer.json'), '--locations', path.join(dir, 'loc.json'), '--output', out]);
  assert.equal(r.status, 0, r.stderr);
  for (const f of ['audit.json', 'report.html', 'findings.csv', 'summary.md', 'teste-com-usuarios.md', 'screens/x.png', 'snapshots/x.json']) assert.ok(fs.existsSync(path.join(out, f)), f);
  const result = readJSON(path.join(out, 'audit.json'));
  assert.equal(result.findings.length, 2);
  assert.ok(result.findings.every(f => f.lane));
  const byRule = Object.fromEntries(result.findings.map(f => [f.rule, f]));
  assert.equal(byRule['ds-token-literal'].sourceLocation, 'src/a.css:10');
  assert.equal(byRule['ds-token-literal'].lane, 'simple');
  assert.equal(byRule['heuristic-4'].lane, 'user-validation');
  assert.deepEqual([result.finalization.review, result.finalization.locations, result.finalization.clientProfile], [1, 1, null]);
  assert.match(fs.readFileSync(path.join(out, 'findings.csv'), 'utf8'), /"lane","heuristic","usability_severity","profile","module"/);
  assert.match(fs.readFileSync(path.join(out, 'summary.md'), 'utf8'), /Correções rápidas: 1/);
});
test('repetir a mesma pasta de saída falha', () => {
  const {dir, col} = fixture(); const out = path.join(dir, 'final'); const args = ['--input', path.join(col, 'audit.json'), '--output', out];
  assert.equal(run(args).status, 0);
  const again = run(args);
  assert.notEqual(again.status, 0); assert.match(again.stderr, /já contém uma avaliação/);
});
test('recusa saída igual à pasta da coleta', () => {
  const {col} = fixture(); const r = run(['--input', path.join(col, 'audit.json'), '--output', col]);
  assert.notEqual(r.status, 0); assert.match(r.stderr, /pasta da coleta/);
});
test('sourceLocation inválida no parecer é recusada com o índice do item', () => {
  const {dir, col} = fixture(); const p = readJSON(path.join(dir, 'parecer.json')); p[0].sourceLocation = 'sem-linha';
  writeJSON(path.join(dir, 'parecer.json'), p);
  const r = run(['--input', path.join(col, 'audit.json'), '--review', path.join(dir, 'parecer.json'), '--output', path.join(dir, 'o')]);
  assert.notEqual(r.status, 0); assert.match(r.stderr, /Parecer item 0: sourceLocation/);
  assert.ok(!fs.existsSync(path.join(dir, 'o')));
});
test('client-profile exige perfil.json e é armazenado', () => {
  const {dir, col} = fixture(); const prof = path.join(dir, 'perfil'); fs.mkdirSync(prof);
  const args = ['--input', path.join(col, 'audit.json'), '--client-profile', prof];
  assert.match(run([...args, '--output', path.join(dir, 'o1')]).stderr, /perfil\.json/);
  writeJSON(path.join(prof, 'perfil.json'), {nome: 'Cliente Exemplo'});
  assert.equal(run([...args, '--output', path.join(dir, 'o2')]).status, 0);
  const result = readJSON(path.join(dir, 'o2/audit.json'));
  assert.equal(result.clientProfile.nome, 'Cliente Exemplo'); assert.equal(result.finalization.clientProfile, 'perfil');
});
test('itens do parecer recebem a captura da tela ou do passo e regiões distintas não colidem', () => {
  const {dir, col, audit} = fixture();
  fs.writeFileSync(path.join(col, 'screens/p2.png'), 'png');
  audit.coverage.push({screen: 'jornada', state: 'journey', profile: 'anonimo', viewport: '1366x768', kind: 'journey', module: 'Início', status: 'evaluated',
    steps: [{capture: 'passo-2', screenshot: 'screens/p2.png', pageHeight: 1500, status: 'evaluated'}]});
  audit.coverage[0].pageHeight = 900;
  writeJSON(path.join(col, 'audit.json'), audit);
  const p = readJSON(path.join(dir, 'parecer.json'));
  const rect = (x, extra = {}) => ({...p[0], region: {x, y: 10, width: 50, height: 20}, ...extra});
  writeJSON(path.join(dir, 'parecer.json'), [rect(10), rect(200), rect(10, {screen: 'jornada', state: 'passo-2'})]);
  const out = path.join(dir, 'final');
  const r = run(['--input', path.join(col, 'audit.json'), '--review', path.join(dir, 'parecer.json'), '--output', out]);
  assert.equal(r.status, 0, r.stderr);
  const usability = readJSON(path.join(out, 'audit.json')).findings.filter(f => f.category === 'usability');
  assert.equal(usability.length, 3);
  assert.deepEqual(usability.map(f => [f.screenshot, f.pageHeight]), [['screens/x.png', 900], ['screens/x.png', 900], ['screens/p2.png', 1500]]);
  assert.match(fs.readFileSync(path.join(out, 'report.html'), 'utf8'), /data:image\/png;base64,/);
});
test('region {selector} recebe a caixa do retrato da captura e seletor ausente é recusado', () => {
  const {dir, col} = fixture(); const out = path.join(dir, 'final');
  const r = run(['--input', path.join(col, 'audit.json'), '--review', path.join(dir, 'parecer.json'), '--output', out]);
  assert.equal(r.status, 0, r.stderr);
  const item = readJSON(path.join(out, 'audit.json')).findings.find(f => f.category === 'usability');
  assert.deepEqual(item.box, {x: 5, y: 40, width: 120, height: 30}); assert.equal(item.selector, '.nav');
  const p = readJSON(path.join(dir, 'parecer.json')); p[0].region = {selector: '.inexistente'}; writeJSON(path.join(dir, 'parecer.json'), p);
  const bad = run(['--input', path.join(col, 'audit.json'), '--review', path.join(dir, 'parecer.json'), '--output', path.join(dir, 'o')]);
  assert.notEqual(bad.status, 0); assert.match(bad.stderr, /Parecer item 0: region seletor não encontrado no retrato da captura/);
  assert.ok(!fs.existsSync(path.join(dir, 'o')));
});
test('report.html embute só o nome do perfil e nenhum caminho absoluto', () => {
  const {dir, col, audit} = fixture(); const prof = path.join(dir, 'perfil'); fs.mkdirSync(prof);
  writeJSON(path.join(prof, 'perfil.json'), {nome: 'Cliente Exemplo', userTestTemplate: '## Roteiro {modulo}', contato: 'pessoa@cliente.example'});
  audit.sourceIndex.root = path.join(dir, 'codigo'); audit.warnings = [`Arquivo de tokens não analisado: ${path.join(dir, 'tokens', 'b.css')} (CSS inválido).`, 'Data 25/10/2026 e http://127.0.0.1:9/a/b preservadas.'];
  writeJSON(path.join(col, 'audit.json'), audit);
  const out = path.join(dir, 'final');
  const r = run(['--input', path.join(col, 'audit.json'), '--client-profile', prof, '--output', out]);
  assert.equal(r.status, 0, r.stderr);
  const html = fs.readFileSync(path.join(out, 'report.html'), 'utf8');
  for (const text of [dir, fs.realpathSync(dir), '/Users/', 'pessoa@cliente.example', 'userTestTemplate']) assert.ok(!html.includes(text), text);
  assert.match(html, /Cliente Exemplo/); assert.match(html, /tokens não analisado: b\.css/); assert.match(html, /25\/10\/2026 e http:\/\/127\.0\.0\.1:9\/a\/b/);
  assert.equal(readJSON(path.join(out, 'audit.json')).finalization.clientProfile, 'perfil');
});
