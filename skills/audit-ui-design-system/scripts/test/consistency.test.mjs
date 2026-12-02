import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeConsistency, groupKey} from '../consistency.mjs';
import {groupFindings, validateDS} from '../core.mjs';

const BASE = {color: 'rgb(255, 255, 255)', 'border-color': 'rgb(11, 92, 173)', 'border-radius': '4px', 'font-size': '14px', 'font-weight': '600', height: '36px'};
let n = 0;
const el = (role, classes, bg, extra = {}) => ({id: 'e' + (++n), role, tag: role === 'button' ? 'button' : 'div', name: 'x', text: 'x', selector: '#el' + n, classes,
  dsComponent: null, box: {x: 0, y: 0, width: 10, height: 10}, styles: {...BASE, 'background-color': bg}, ...extra});
const capture = (screen, elements, presence) => ({screen, state: 'initial', profile: 'anonimo', viewport: '1366x768', module: 'Mod', snapshot: {url: 'http://x/' + screen, elements, truncated: []}, ...(presence ? {presence} : {})});
const tokenDS = token => ({tokens: [{name: 'color-primary', value: '#0B5CAD', type: 'color', cssVariable: '--color-primary', source: 'tokens', pointer: 'tokens.css:1', ...token}], presenceRules: []});
const scenario = () => [
  capture('a', [el('button', ['btn-primary', 'mt-2'], 'rgb(11, 92, 173)')]),
  capture('b', [el('button', ['btn-primary'], 'rgb(11, 92, 173)')]),
  capture('c', [el('button', ['mt-2', 'btn-primary'], 'rgb(11, 92, 173)')]),
  capture('d', [el('button', ['btn-primary'], 'rgb(26, 115, 232)')])
];

test('consistência: variante divergente sem token com token de código vira achado confirmado', () => {
  const {groups, findings} = analyzeConsistency(scenario(), tokenDS({origin: 'code', reviewed: true}));
  const multi = groups.filter(g => g.variants.length > 1);
  assert.equal(multi.length, 1);
  const g = multi[0];
  assert.equal(g.role, 'button'); assert.equal(g.key, 'button.btn-primary'); assert.equal(g.variants.length, 2);
  const dominant = g.variants.find(v => v.signature === g.dominant);
  assert.deepEqual(dominant.screens, ['a', 'b', 'c']); assert.equal(dominant.tokenMatch, 'color-primary'); assert.equal(dominant.count, 3);
  assert.equal(findings.length, 1);
  const f = findings[0];
  assert.equal(f.category, 'consistency'); assert.equal(f.rule, 'consistency-variant:button'); assert.equal(f.status, 'confirmed'); assert.equal(f.heuristic, 4);
  assert.equal(f.screen, 'd'); assert.equal(f.state, 'initial'); assert.equal(f.profile, 'anonimo'); assert.equal(f.viewport, '1366x768'); assert.equal(f.module, 'Mod');
  assert.deepEqual(f.affectedScreens, ['d']); assert.equal(f.consistencyGroup, g.id);
  assert.equal(f.actual['background-color'], 'rgb(26, 115, 232)'); assert.equal(f.expected['background-color'], 'rgb(11, 92, 173)');
  assert.deepEqual(f.evidence, {method: 'computed-style-comparison', tokenOrigin: 'code', token: 'color-primary'});
  assert.deepEqual(f.changeTypes, ['CSS']);
  assert(f.selector.startsWith('#el'));
});

test('consistência: token de documentação não revisado deixa o achado em needs-review', () => {
  const {findings} = analyzeConsistency(scenario(), tokenDS({origin: 'documentation', reviewed: false}));
  assert.equal(findings.length, 1); assert.equal(findings[0].status, 'needs-review'); assert.equal(findings[0].evidence.tokenOrigin, 'documentation');
});

test('consistência: sem token correspondente o achado fica em needs-review', () => {
  const {findings} = analyzeConsistency(scenario(), {tokens: []});
  assert.equal(findings.length, 1); assert.equal(findings[0].status, 'needs-review'); assert.equal(findings[0].evidence.tokenOrigin, null);
});

test('consistência: empate em telas favorece a variante com token, heading e img sem componente ficam de fora, grupo em uma tela não gera achado', () => {
  const caps = [
    capture('a', [el('button', ['btn'], 'rgb(26, 115, 232)'), el('heading', ['title'], 'rgb(1, 1, 1)'), el('tag', ['badge'], 'rgb(1, 1, 1)'), el('tag', ['badge'], 'rgb(2, 2, 2)')]),
    capture('b', [el('button', ['btn'], 'rgb(11, 92, 173)'), el('heading', ['title'], 'rgb(2, 2, 2)'), el('img', ['logo'], 'rgb(2, 2, 2)', {dsComponent: 'Logo'})]),
    capture('c', [el('img', ['logo'], 'rgb(3, 3, 3)', {dsComponent: 'Logo'})])
  ];
  const {groups, findings} = analyzeConsistency(caps, tokenDS({origin: 'code', reviewed: true}));
  assert.equal(groups.some(g => g.role === 'heading'), false);
  const button = groups.find(g => g.key === 'button.btn');
  assert.equal(button.variants.find(v => v.signature === button.dominant).tokenMatch, 'color-primary');
  assert.equal(findings.filter(f => f.consistencyGroup === button.id).length, 1);
  assert.equal(findings.find(f => f.consistencyGroup === button.id).screen, 'a');
  assert.equal(findings.some(f => f.rule === 'consistency-variant:tag'), false);
  assert(groups.some(g => g.key === 'img:Logo'));
  assert.equal(findings.filter(f => f.rule === 'consistency-variant:img').length, 1);
});

test('consistência: regra de presença gera achado apenas onde o escopo existe e o exigido não', () => {
  const rule = {id: 'tabela-ordenavel', role: 'table', scopeSelector: 'table', requiredSelector: 'th[aria-sort]', reference: {source: 'ds', pointer: 'Tabela'}};
  const caps = [
    capture('lista-a', [], [{id: 'tabela-ordenavel', scope: 1, missing: 0}]),
    capture('lista-b', [], [{id: 'tabela-ordenavel', scope: 2, missing: 1}]),
    capture('home', [], [{id: 'tabela-ordenavel', scope: 0, missing: 0}])
  ];
  const {findings} = analyzeConsistency(caps, {tokens: [], presenceRules: [rule]});
  assert.equal(findings.length, 1);
  const f = findings[0];
  assert.equal(f.rule, 'consistency-presence:tabela-ordenavel'); assert.equal(f.status, 'confirmed'); assert.equal(f.screen, 'lista-b');
  assert.equal(f.heuristic, 4); assert.equal(f.category, 'consistency'); assert.deepEqual(f.reference, rule.reference);
  assert.equal(f.actual, '1 de 2 sem th[aria-sort]');
});

test('consistência: classe utilitária não separa grupos', () => {
  const {groups} = analyzeConsistency(scenario(), {tokens: []});
  assert.equal(groups.filter(g => g.role === 'button').length, 1);
});

test('groupFindings agrupa consistência por grupo e assinatura, e não por seletor', () => {
  const f = (id, selector, signature) => ({id, category: 'consistency', rule: 'consistency-variant:button', selector, screen: 's' + id, consistencyGroup: 'g1', variantSignature: signature});
  const groups = groupFindings([f('1', '#a', 'x'), f('2', '#b', 'x'), f('3', '#c', 'y'), {id: '4', rule: 'label', selector: '#a', screen: 's'}]);
  assert.equal(groups.length, 3);
  assert.deepEqual(groups.find(g => g.findings.includes('1')).findings, ['1', '2']);
});

test('validateDS valida presenceRules', () => {
  const ds = {schemaVersion: '1.0', name: 'DS', sources: [{id: 'ds', location: 'x', revision: '1'}]};
  const rule = {id: 'r', role: 'table', scopeSelector: 'table', requiredSelector: 'th[aria-sort]', reference: {source: 'ds', pointer: 'Tabela'}};
  assert.equal(validateDS({...ds, presenceRules: [rule]}).presenceRules.length, 1);
  assert.throws(() => validateDS({...ds, presenceRules: {}}), /presenceRules/);
  assert.throws(() => validateDS({...ds, presenceRules: [{...rule, requiredSelector: ''}]}), /presenceRules/);
  assert.throws(() => validateDS({...ds, presenceRules: [rule, rule]}), /presenceRules/);
  assert.throws(() => validateDS({...ds, presenceRules: [{...rule, reference: {source: 'outra', pointer: 'x'}}]}), /referenciar/);
});

test('consistência: variante com token fora da predominante espera a predominante, não a si mesma', () => {
  const caps = [capture('a', [el('button', ['k'], 'rgb(9, 9, 9)')]), capture('b', [el('button', ['k'], 'rgb(9, 9, 9)')]), capture('c', [el('button', ['k'], 'rgb(11, 92, 173)')]), capture('d', [el('button', ['k'], 'rgb(5, 5, 5)')])];
  const {findings} = analyzeConsistency(caps, tokenDS({origin: 'code', reviewed: true}));
  const byScreen = s => findings.find(f => f.screen === s);
  assert.equal(byScreen('c').expected['background-color'], 'rgb(9, 9, 9)'); assert.equal(byScreen('c').status, 'needs-review');
  assert.equal(byScreen('d').expected['background-color'], 'rgb(11, 92, 173)'); assert.equal(byScreen('d').status, 'confirmed');
});

test('consistência: token de texto branco não impede o achado confirmado e a evidência aponta o token do fundo', () => {
  const ds = tokenDS({origin: 'code', reviewed: true});
  ds.tokens.unshift({name: 'color-white', value: '#FFFFFF', type: 'color', cssVariable: '--color-white', origin: 'code', reviewed: true, source: 'tokens', pointer: 'tokens.css:2'});
  const {groups, findings} = analyzeConsistency(scenario(), ds);
  assert.equal(findings.length, 1); assert.equal(findings[0].status, 'confirmed'); assert.equal(findings[0].evidence.token, 'color-primary');
  const g = groups.find(x => x.id === findings[0].consistencyGroup);
  assert.equal(g.variants.find(v => v.signature !== g.dominant).tokenMatch, null);
});

test('consistência: variante com token de código prevalece como referência sobre a dominante com token de documentação', () => {
  const ds = {tokens: [
    {name: 'doc-blue', value: '#0B5CAD', type: 'color', origin: 'documentation', reviewed: false, source: 'doc', pointer: 'doc:1'},
    {name: 'code-blue', value: '#0A0A0A', type: 'color', origin: 'code', reviewed: true, source: 'tokens', pointer: 'tokens.css:3'}]};
  const caps = [capture('a', [el('button', ['k'], 'rgb(11, 92, 173)')]), capture('b', [el('button', ['k'], 'rgb(11, 92, 173)')]), capture('c', [el('button', ['k'], 'rgb(11, 92, 173)')]),
    capture('d', [el('button', ['k'], 'rgb(10, 10, 10)')]), capture('e', [el('button', ['k'], 'rgb(5, 5, 5)')])];
  const {findings} = analyzeConsistency(caps, ds);
  const e = findings.find(f => f.screen === 'e');
  assert.equal(e.status, 'confirmed'); assert.equal(e.evidence.tokenOrigin, 'code'); assert.equal(e.evidence.token, 'code-blue');
  assert.equal(e.expected['background-color'], 'rgb(10, 10, 10)');
});

test('consistência: altura auto ou de elemento inline fica fora da assinatura', () => {
  const link = (h, display) => el('link', ['govuk-link'], 'rgba(0, 0, 0, 0)', {styles: {...BASE, 'background-color': 'rgba(0, 0, 0, 0)', height: h, display}});
  const inline = analyzeConsistency([capture('a', [link('19px', 'inline')]), capture('b', [link('24px', 'inline')]), capture('c', [link('40px', 'block')])], {});
  assert.equal(inline.groups[0].variants.length, 2, 'inline com alturas diferentes vira uma variante, bloco com altura fixa é a outra');
  const auto = analyzeConsistency([capture('a', [link('auto', 'block')]), capture('b', [link('auto', 'flex')])], {});
  assert.equal(auto.groups[0].variants.length, 1);
  const block = analyzeConsistency([capture('a', [link('19px', 'inline-block')]), capture('b', [link('24px', 'inline-block')])], {});
  assert.equal(block.groups[0].variants.length, 2, 'inline-block mantém a altura');
});

test('consistência: chave do grupo inclui modificadores BEM', () => {
  const key = classes => groupKey({role: 'button', classes});
  assert.equal(key(['govuk-button']), 'button.govuk-button');
  assert.equal(key(['mt-2', 'govuk-button', 'govuk-button--warning']), 'button.govuk-button.govuk-button--warning');
  assert.equal(key(['govuk-button', 'govuk-button--start', 'govuk-button--secondary']), 'button.govuk-button.govuk-button--secondary.govuk-button--start');
  assert.notEqual(key(['govuk-button', 'govuk-button--secondary']), key(['govuk-button']));
});
