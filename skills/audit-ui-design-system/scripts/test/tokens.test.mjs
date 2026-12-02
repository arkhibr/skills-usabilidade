import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {extractCssTokens, normalizeColor} from '../tokens.mjs';
import {loadDS} from '../core.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tokens-'));
const write = (dir, rel, text) => { const f = path.join(dir, rel); fs.mkdirSync(path.dirname(f), {recursive: true}); fs.writeFileSync(f, text); };

test('extractCssTokens lê css e scss com tipos, origem e ponteiro', () => {
  const dir = tmp();
  write(dir, 'a.css', ':root{--color-primary:#0B5CAD;--space-2:8px}');
  write(dir, 'sub/b.scss', '$brand: #FF5C39;\n');
  write(dir, 'node_modules/x/c.css', ':root{--ignored:#fff}');
  const {tokens, unsupported} = extractCssTokens(dir);
  assert.equal(tokens.length, 3);
  assert.deepEqual(unsupported, []);
  const by = n => tokens.find(t => t.name === n);
  assert.equal(by('color-primary').type, 'color');
  assert.equal(by('color-primary').cssVariable, '--color-primary');
  assert.equal(by('space-2').type, 'dimension');
  assert.equal(by('brand').type, 'color');
  assert.equal(by('brand').origin, 'code');
  assert.equal(by('brand').reviewed, true);
  assert.equal(by('brand').source, path.join('sub', 'b.scss'));
  assert.equal(by('brand').pointer, path.join('sub', 'b.scss') + ':1');
});

test('scss que o PostCSS não lê usa o fallback por linha', () => {
  const dir = tmp();
  write(dir, 'x.scss', '@mixin m($a) { color: red; }\n.a { &:hover { b: c } \n$brand: #fff;\n--gap: 4px;\n');
  write(dir, 'y.scss', '$ok: 1rem;\n@include foo(;\n.a {\n');
  const {tokens, unsupported} = extractCssTokens(dir);
  assert.ok(tokens.some(t => t.name === 'ok' && t.type === 'dimension'));
  assert.deepEqual(unsupported, []);
});

test('tipos: fonte, desconhecido e palavras-chave', () => {
  const dir = tmp();
  write(dir, 'a.css', ':root{--font-body:"Inter", sans-serif;--c1:transparent;--c2:white;--z:3}');
  const {tokens} = extractCssTokens(dir);
  const by = n => tokens.find(t => t.name === n).type;
  assert.equal(by('font-body'), 'font');
  assert.equal(by('c1'), 'unknown');
  assert.equal(by('c2'), 'unknown');
  assert.equal(by('z'), 'unknown');
});

test('css inválido vai para unsupported', () => {
  const dir = tmp();
  write(dir, 'bad.css', 'a { color: red');
  const {unsupported} = extractCssTokens(dir);
  assert.equal(unsupported.length, 1);
  assert.equal(unsupported[0].file, 'bad.css');
});

test('normalizeColor', () => {
  assert.equal(normalizeColor('#0B5CAD'), 'rgb(11, 92, 173)');
  assert.equal(normalizeColor('#0b5cad'), 'rgb(11, 92, 173)');
  assert.equal(normalizeColor('#fff'), 'rgb(255, 255, 255)');
  assert.equal(normalizeColor('#fff8'), 'rgba(255, 255, 255, 0.53)');
  assert.equal(normalizeColor('#0B5CAD80'), 'rgba(11, 92, 173, 0.5)');
  assert.equal(normalizeColor('#0B5CADFF'), 'rgb(11, 92, 173)');
  assert.equal(normalizeColor('rgb(11,92,173)'), 'rgb(11, 92, 173)');
  assert.equal(normalizeColor(' RGBA( 11 , 92 , 173 , 1 ) '), 'rgb(11, 92, 173)');
  assert.equal(normalizeColor('rgba(11, 92, 173, 0.5)'), 'rgba(11, 92, 173, 0.5)');
  assert.equal(normalizeColor('var(--x)'), null);
  assert.equal(normalizeColor('white'), null);
  assert.equal(normalizeColor('#12'), null);
});

test('loadDS com tokenRoots acrescenta tokens de código e marca os manuais', () => {
  const dir = tmp();
  write(dir, 'src/t.css', ':root{--color-primary:#0B5CAD}');
  write(dir, 'design-system.audit.json', JSON.stringify({
    schemaVersion: '1.0', name: 'DS', sources: [{id: 's', location: 'x', revision: 'unknown'}],
    tokenRoots: ['src'],
    tokens: [{name: 'manual', value: '#fff', type: 'color'}, {name: 'rev', value: '#000', type: 'color', origin: 'code', reviewed: true}]
  }));
  const {ds} = loadDS(dir);
  const code = ds.tokens.find(t => t.name === 'color-primary');
  assert.equal(code.origin, 'code');
  assert.equal(code.reviewed, true);
  assert.equal(code.source, 't.css');
  const manual = ds.tokens.find(t => t.name === 'manual');
  assert.equal(manual.origin, 'documentation');
  assert.equal(manual.reviewed, false);
  assert.equal(ds.tokens.find(t => t.name === 'rev').origin, 'code');
});

test('validateDS recusa tokenRoots inválido e origin desconhecida', async () => {
  const {validateDS} = await import('../core.mjs');
  const base = {schemaVersion: '1.0', name: 'DS', sources: [{id: 's', location: 'x', revision: 'u'}]};
  assert.throws(() => validateDS({...base, tokenRoots: 'src'}), /tokenRoots/);
  assert.throws(() => validateDS({...base, tokens: [{name: 'a', value: 'b', origin: 'x'}]}), /origin/);
});

test('flags !default e !global saem do valor no caminho do PostCSS', () => {
  const dir = tmp();
  write(dir, 'a.scss', '$brand: #FF5C39 !default;\n$g: 1rem !global;\n');
  const {tokens} = extractCssTokens(dir);
  const brand = tokens.find(t => t.name === 'brand');
  assert.equal(brand.value, '#FF5C39');
  assert.equal(brand.type, 'color');
  assert.equal(tokens.find(t => t.name === 'g').value, '1rem');
});

test('loadDS marca tokens de tokenFiles como code e revisados', () => {
  const dir = tmp();
  write(dir, 'tokens.json', JSON.stringify({color: {primary: {$value: '#0B5CAD', $type: 'color'}}}));
  write(dir, 'design-system.audit.json', JSON.stringify({
    schemaVersion: '1.0', name: 'DS', sources: [{id: 's', location: 'x', revision: 'unknown'}],
    tokenFiles: [{path: 'tokens.json', source: 's'}]
  }));
  const t = loadDS(dir).ds.tokens.find(x => x.name === 'color.primary');
  assert.equal(t.origin, 'code');
  assert.equal(t.reviewed, true);
});
