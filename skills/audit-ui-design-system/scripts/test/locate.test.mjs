import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {findCandidates} from '../locate.mjs';
import {readJSON, writeJSON} from '../core.mjs';

const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../locate.mjs');
function sources() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'loc-'));
  const src = path.join(dir, 'sistema'); fs.mkdirSync(path.join(src, 'node_modules/lib'), {recursive: true});
  fs.writeFileSync(path.join(src, 'Metas.aspx'), '<div>\n<asp:Button CssClass="btn-meta-salvar" Text="Salvar meta" />\n</div>\n');
  fs.writeFileSync(path.join(src, 'metas.component.html'), '<button class="btn btn-primary">Salvar meta</button>\n');
  fs.writeFileSync(path.join(src, 'metas.scss'), '.btn-meta-salvar { background: #1A73E8; }\n');
  fs.writeFileSync(path.join(src, 'node_modules/lib/x.css'), '.btn-meta-salvar { color: red; }\n');
  fs.writeFileSync(path.join(src, 'notas.txt'), 'btn-meta-salvar\n');
  return {dir, src};
}
const finding = {id: 'f1', selector: '.btn-meta-salvar >> nth=0', actual: {'background-color': 'rgb(26, 115, 232)'}, expected: {'background-color': 'rgb(0, 0, 0)'}};

test('encontra ASPX e SCSS pela classe e pela cor, ignorando node_modules', () => {
  const {src} = sources();
  const found = findCandidates([src], finding);
  const files = found.map(c => `${c.file}:${c.line}`);
  assert.ok(files.includes('sistema/Metas.aspx:2'), files.join());
  assert.ok(files.includes('sistema/metas.scss:1'));
  assert.ok(!files.some(f => f.includes('node_modules') || f.includes('notas.txt')));
  assert.match(found.find(c => c.file.endsWith('metas.scss')).reason, /classe btn-meta-salvar/);
  assert.match(found.find(c => c.file.endsWith('metas.scss')).reason, /cor/);
});

test('cor sozinha localiza o SCSS pelo hex', () => {
  const {src} = sources();
  const found = findCandidates([src], {id: 'c', actual: {'background-color': 'rgb(26, 115, 232)'}, expected: {'background-color': 'rgb(0, 0, 0)'}});
  assert.deepEqual(found.map(c => `${c.file}:${c.line}`), ['sistema/metas.scss:1']);
});

test('texto visível entra só quando informado e fica abaixo de id e classe', () => {
  const {src} = sources();
  const found = findCandidates([src], {id: 'f2', selector: '#nada >> nth=2'}, {text: 'Salvar meta'});
  assert.deepEqual(found.map(c => c.file), ['sistema/Metas.aspx', 'sistema/metas.component.html']);
  assert.match(found[0].reason, /texto/);
  assert.deepEqual(findCandidates([src], {id: 'f3', selector: '#nada'}), []);
  const mixed = findCandidates([src], finding, {text: 'Salvar meta'});
  assert.match(mixed[0].reason, /classe/); assert.match(mixed.at(-1).reason, /texto/);
});

test('classes utilitárias, sufixos do Playwright e alvos do axe', () => {
  const {src} = sources();
  assert.deepEqual(findCandidates([src], {id: 'f4', selector: '.mt-3 >> nth=1'}), []);
  const axe = findCandidates([src], {id: 'f5', selector: 'iframe >>> .btn-meta-salvar'});
  assert.ok(axe.length >= 2);
});

test('atributo data, hex curto e limite de candidatos', () => {
  const {src} = sources();
  fs.writeFileSync(path.join(src, 'a.html'), '<input data-testid="meta-x">\n');
  fs.writeFileSync(path.join(src, 'b.css'), 'a { color: #fff; }\n');
  assert.match(findCandidates([src], {id: 'a', selector: 'input[data-testid="meta-x"]'})[0].reason, /atributo/);
  assert.equal(findCandidates([src], {id: 'b', actual: {color: 'rgb(255, 255, 255)'}, expected: {color: 'rgb(0, 0, 0)'}})[0].file, 'sistema/b.css');
  assert.equal(findCandidates([src], finding, {max: 1}).length, 1);
});

test('comando grava candidatos, usa o texto do retrato e lista arquivo grande', () => {
  const {dir, src} = sources();
  fs.writeFileSync(path.join(src, 'grande.css'), 'x'.repeat(2 * 1024 * 1024 + 1));
  const col = path.join(dir, 'coleta'); fs.mkdirSync(path.join(col, 'snapshots'), {recursive: true});
  writeJSON(path.join(col, 'snapshots/s.json'), {elements: [{selector: '#alvo', text: 'Salvar meta', name: '', classes: []}]});
  writeJSON(path.join(col, 'audit.json'), {findings: [{id: 'f9', selector: '#alvo >> nth=0', screen: 'metas', state: 'initial', profile: 'anonimo', viewport: '1366x768'}],
    coverage: [{screen: 'metas', state: 'initial', profile: 'anonimo', viewport: '1366x768', kind: 'screen', status: 'evaluated', snapshot: 'snapshots/s.json'}]});
  const out = path.join(dir, 'candidatos.json');
  const r = spawnSync('node', [script, '--audit', path.join(col, 'audit.json'), '--source', src, '--output', out], {encoding: 'utf8'});
  assert.equal(r.status, 0, r.stderr);
  const result = readJSON(out);
  assert.ok(result.generatedAt); assert.deepEqual(result.sources, [src]);
  assert.equal(result.candidates.f9[0].file, 'sistema/Metas.aspx');
  assert.deepEqual(result.skipped, [{file: 'sistema/grande.css', reason: 'file-too-large'}]);
  assert.equal(spawnSync('node', [script, '--audit', 'x'], {encoding: 'utf8'}).status, 1);
});

test('cor textual em actual e wwwroot/lib em qualquer profundidade', () => {
  const {src} = sources();
  fs.mkdirSync(path.join(src, 'Web/wwwroot/lib/x'), {recursive: true});
  fs.writeFileSync(path.join(src, 'Web/wwwroot/lib/x/b.css'), 'a { color: #1a73e8; }\n');
  const found = findCandidates([src], {id: 's', actual: 'rgb(26, 115, 232)', expected: 'rgb(0, 0, 0)'});
  assert.deepEqual(found.map(c => `${c.file}:${c.line}`), ['sistema/metas.scss:1']);
  assert.deepEqual(findCandidates([src], {id: 's2', actual: 'rgb(26, 115, 232)', expected: 'rgb(26, 115, 232)'}), []);
});
