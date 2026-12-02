import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {classifyChange, occurrenceKey, visibleBox, skillRoot, finalizeFindings, flattenTokens, validateDS, validateTargets, safeURL} from '../core.mjs';
import {analyzeSource} from '../source.mjs';
import {renderReport, renderCSV} from '../report.mjs';

const ref = {source: 'repo', pointer: 'Button'};
const ds = {schemaVersion: '1.0', name: 'Sample', sources: [{id: 'repo', location: '/ds', revision: 'v1'}], components: [{id: 'Button', name: 'Button', reference: ref, imports: [{module: '@sample/ui', export: 'Button'}], props: {variant: {allowed: ['primary'], reference: ref}}}]};
test('require provenance for DS rules; incomplete catalog remains incomplete', () => {
  assert.equal(validateDS(ds).catalogComplete, false);
  assert.throws(() => validateDS({...ds, components: [{id: 'Button', name: 'Button'}]}), /referenciar/);
});
test('rejeita match de contrato desconhecido', () => {
  const c = {...ds.components[0], contracts: [{id: 'm', type: 'attribute', property: 'data-x', expected: 'a', match: 'regex', reference: ref}]};
  assert.throws(() => validateDS({...ds, components: [c]}), /match/);
});
test('reject credential URLs, duplicate states and arbitrary executable actions', () => {
  assert.throws(() => safeURL('https://user:secret@example.com'), /credenciais/);
  assert.throws(() => validateTargets({screens: [{id: 'a', url: 'https://example.com', states: [{id: 'x'}, {id: 'x'}]}]}), /duplicados/);
  assert.throws(() => validateTargets({screens: [{id: 'a', url: 'https://example.com', steps: [{action: 'evaluate', selector: 'body'}]}]}), /não suportada/);
});
test('flatten native DTCG tokens without inventing css variable names', () => {
  assert.deepEqual(flattenTokens({color: {brand: {$type: 'color', $value: '#fff'}}}), [{name: 'color.brand', type: 'color', value: '#fff'}]);
});
test('CSS type alone never creates a low-complexity claim without source', () => {
  const result = classifyChange({rule: 'ds-token-literal'});
  assert.deepEqual(result.types, ['CSS']); assert.equal(result.level, 'indeterminate');
  assert.equal(classifyChange({rule: 'ds-token-literal', sourceLocation: 'tokens.css:1', scope: 'global-token'}).level, 'high');
  assert.equal(classifyChange({rule: 'source-outside-catalog', sourceLocation: 'App.tsx:10'}).level, 'indeterminate');
  assert.equal(classifyChange({rule: 'source-outside-catalog', sourceLocation: 'App.tsx:10'}).confidence, 'low');
});
test('baseline absence is not automatically a resolved issue', () => {
  const first = finalizeFindings([{rule: 'label', screen: 'a', state: 'x', viewport: '800x600', selector: '#name'}]);
  const next = finalizeFindings([], null, first.findings);
  assert.equal(next.absentFromCurrent[0].lifecycle, 'not-observed');
});
test('resolve JSX aliases and namespaces; identify props and local candidates', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-audit-source-'));
  try {
    fs.writeFileSync(path.join(root, 'App.tsx'), `import {Button as Action} from '@sample/ui'; import * as UI from '@sample/ui'; export const App=()=> <><Action variant="danger"/><UI.Button variant="primary"/><Local/></>;`);
    const result = analyzeSource(root, ds);
    assert.equal(result.componentUses.length, 2);
    assert.equal(result.findings.filter(f => f.rule.startsWith('ds-source-prop')).length, 1);
    assert.equal(result.findings.find(f => f.component === 'Local').status, 'needs-review');
    assert.deepEqual(result.consumers.Button, ['App.tsx']);
  } finally {fs.rmSync(root, {recursive: true, force: true});}
});
test('report escapes script payloads and produces valid client-side JavaScript', () => {
  const result = {generatedAt: '2026-10-25T12:00:00.000Z', designSystem: {name: '</script><script>alert(1)</script>'}, findings: [], coverage: [], groups: [], designSystemReview: [], warnings: [], limitations: []};
  const html = renderReport(result);
  assert(!html.includes('<script>alert(1)</script>'));
  const client = html.match(/<\/script><script>([\s\S]*?)<\/script>/)[1];
  new vm.Script(client);
});
test('relatório exibe os rótulos das quatro filas e escapa títulos', () => {
  const change = {types: ['CSS'], level: 'low', confidence: 'low', scope: 'local', reasons: [], note: ''};
  const lanes = ['user-validation', 'untraced', 'simple', 'design-decision'];
  const findings = lanes.map((lane, i) => ({id: 'F-' + i, category: 'consistency', status: 'confirmed', severity: 'minor', lane, change, title: '<img src=x onerror=alert(1)>', screen: 's'}));
  const html = renderReport({generatedAt: '2026-10-25T12:00:00.000Z', designSystem: {name: 'DS'}, findings, coverage: [], groups: [], designSystemReview: [], warnings: [], limitations: []});
  for (const label of ['Correções rápidas', 'Decisões de design', 'Hipóteses para testar', 'Sem origem no código']) assert(html.includes(label), label);
  assert(!html.includes('<img src=x'));
  assert(!/https?:\/\//.test(html.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '')));
});
test('CSV defuses spreadsheet formulas', () => {
  const csv = renderCSV({findings: [{id: '=1+1', change: {types: [], level: 'low', confidence: 'low'}}]});
  assert(csv.includes("\"'=1+1\""));
});
test('perfis: tela não pode citar perfil não declarado', () => {
  const screen = {id: 'a', url: 'https://example.com', profiles: ['gestor']};
  assert.throws(() => validateTargets({profiles: [{id: 'admin'}], screens: [screen]}), /gestor/);
  assert.throws(() => validateTargets({screens: [screen]}), /gestor/);
  assert.doesNotThrow(() => validateTargets({profiles: [{id: 'gestor'}], screens: [screen]}));
  assert.doesNotThrow(() => validateTargets({screens: [{...screen, profiles: ['anonimo']}]}));
  assert.throws(() => validateTargets({profiles: [{id: 'g'}, {id: 'g'}], screens: [{id: 'a', url: 'https://example.com'}]}), /duplicados/);
});
test('perfis: storageState dentro da pasta da skill é recusado', () => {
  const targets = file => ({profiles: [{id: 'gestor', storageState: file}], screens: [{id: 'a', url: 'https://example.com'}]});
  assert.throws(() => validateTargets(targets(path.join(skillRoot, 'sessao.json'))), /fora da pasta da skill/);
  assert.throws(() => validateTargets(targets('../sessao.json'), path.join(skillRoot, 'scripts')), /fora da pasta da skill/);
  assert.doesNotThrow(() => validateTargets(targets(path.join(os.tmpdir(), 'sessao.json'))));
});
test('occurrenceKey distingue perfis', () => {
  const base = {category: 'consistency', rule: 'label', screen: 'a', state: 'x', viewport: '800x600', selector: '#n'};
  assert.notEqual(occurrenceKey({...base, profile: 'anonimo'}), occurrenceKey({...base, profile: 'gestor'}));
});
test('perfis: lista da tela não pode ser vazia nem repetir ids', () => {
  const screen = profiles => ({profiles: [{id: 'gestor'}], screens: [{id: 'a', url: 'https://example.com', profiles}]});
  assert.throws(() => validateTargets(screen([])), /profiles.*não vazia/);
  assert.throws(() => validateTargets(screen('gestor')), /profiles/);
  assert.throws(() => validateTargets(screen(['gestor', 'gestor'])), /profiles.*duplicados/);
});
test('jornadas: passo com writes exige allowWrites, capture não repete, ids não colidem', () => {
  const journey = extra => ({screens: [{id: 'a', url: 'https://example.com', module: 'M', title: 'T'}], journeys: [{id: 'j', url: 'https://example.com/form', steps: [{action: 'click', selector: '#x', writes: true, capture: 'c1'}], ...extra}]});
  assert.throws(() => validateTargets(journey({})), /allowWrites/);
  assert.doesNotThrow(() => validateTargets(journey({allowWrites: true, module: 'Cadastro', title: 'Fluxo'})));
  assert.throws(() => validateTargets(journey({allowWrites: true, steps: [{action: 'click', selector: '#a', capture: 'c'}, {action: 'click', selector: '#b', capture: 'c'}]})), /capture duplicado/);
  assert.throws(() => validateTargets(journey({allowWrites: true, id: 'a'})), /colide/);
  assert.throws(() => validateTargets(journey({allowWrites: true, profiles: ['gestor']})), /gestor/);
  assert.throws(() => validateTargets(journey({allowWrites: true, profiles: []})), /não vazia/);
  assert.throws(() => validateTargets(journey({allowWrites: true, profiles: ['anonimo', 'anonimo']})), /duplicados/);
});
test('caixa inteiramente fora da captura é descartada', () => {
  assert.equal(visibleBox({x: -50, y: 10, width: 50, height: 10}), null);
  assert.equal(visibleBox({x: 10, y: -30, width: 10, height: 20}), null);
  assert.deepEqual(visibleBox({x: -5, y: 0, width: 50, height: 10}), {x: -5, y: 0, width: 50, height: 10});
  assert.notEqual(occurrenceKey({rule: 'heuristic-1', screen: 'a', region: {x: 1, y: 1, width: 5, height: 5}}), occurrenceKey({rule: 'heuristic-1', screen: 'a', region: {x: 9, y: 1, width: 5, height: 5}}));
  assert.equal(occurrenceKey({rule: 'r', screen: 'a'}), occurrenceKey({rule: 'r', screen: 'a', region: {selector: '#x'}}));
});
test('storageState dentro da pasta de resultados é recusado antes de qualquer escrita', async () => {
  const {audit} = await import('../audit.mjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-audit-state-'));
  const out = path.join(root, 'saida'); fs.mkdirSync(out);
  fs.writeFileSync(path.join(root, 'ds.json'), JSON.stringify({schemaVersion: '1.0', name: 'DS', sources: [{id: 'repo', location: '/ds', revision: 'v1'}], components: []}));
  const write = targets => fs.writeFileSync(path.join(root, 'targets.json'), JSON.stringify({screens: [{id: 'a', url: 'http://127.0.0.1:9/a'}], ...targets}));
  const args = {'design-system': path.join(root, 'ds.json'), targets: path.join(root, 'targets.json'), output: out};
  write({profiles: [{id: 'gestor', storageState: 'saida/sessao.json'}]});
  await assert.rejects(audit(args), /storageState do perfil gestor não pode ficar dentro da pasta de resultados/);
  write({storageState: './saida/sub/../sessao.json'});
  await assert.rejects(audit(args), /storageState não pode ficar dentro da pasta de resultados/);
  assert.deepEqual(fs.readdirSync(out), []);
});
test('validateTargets recusa expectedURL que não é URL absoluta, como uma expressão regular', () => {
  const tela = expectedURL => ({screens: [{id: 'a', url: 'https://exemplo.com.br/a', expectedURL}]});
  assert.throws(() => validateTargets(tela('^https://exemplo\\.com\\.br/a/?$')), /expectedURL.*URL absoluta/);
  assert.doesNotThrow(() => validateTargets(tela('https://exemplo.com.br/a/')));
});
