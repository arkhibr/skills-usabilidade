import test from 'node:test';
import assert from 'node:assert/strict';
import {validateReview, validateLocations} from '../review.mjs';

const audit = {
  coverage: [
    {screen: 'home', state: 'default', profile: 'admin', viewport: '1366x768', kind: 'screen', status: 'evaluated'},
    {screen: 'quebrada', state: 'default', profile: 'admin', viewport: '1366x768', kind: 'screen', status: 'failed'},
    {screen: 'compra', state: 'default', profile: 'admin', viewport: '1366x768', kind: 'journey', status: 'evaluated',
      steps: [{capture: 'passo-1', status: 'evaluated'}, {capture: 'passo-2', status: 'failed'}]}
  ],
  findings: [{id: 'F-aaaaaaaa', status: 'confirmed'}, {id: 'F-bbbbbbbb', status: 'hypothesis'}]
};
const item = (extra = {}) => ({
  title: 'Botão principal sem rótulo claro', heuristic: 1, usabilitySeverity: 'alto',
  screen: 'home', state: 'default', profile: 'admin', viewport: '1366x768', region: {selector: '#cta'},
  observed: 'O botão exibe apenas um ícone sem texto.', interpretation: 'O usuário não sabe o que o botão faz.',
  heuristicRationale: 'Falta de visibilidade do estado do sistema.', alternatives: ['Adicionar texto ao botão'],
  proposal: 'Incluir rótulo textual ao lado do ícone.', validation: 'Teste com cinco usuários do perfil admin.',
  learning: 'Ícones isolados exigem rótulo para este público.', ...extra
});
const err = (fn, re) => assert.throws(fn, re);

test('item completo vira hipótese com campos derivados', () => {
  const [f] = validateReview([item()], audit);
  assert.equal(f.status, 'hypothesis');
  assert.equal(f.category, 'usability');
  assert.equal(f.rule, 'heuristic-1');
  assert.equal(f.severity, 'serious');
  assert.equal(f.usabilitySeverity, 'alto');
  assert.equal(f.selector, '#cta');
  assert.equal(f.title, item().title);
});
test('mapeia severidades', () => {
  const sev = ['critico', 'alto', 'medio', 'baixo'].map(s => validateReview([item({usabilitySeverity: s})], audit)[0].severity);
  assert.deepEqual(sev, ['critical', 'serious', 'moderate', 'minor']);
});
test('região por retângulo não define selector', () => {
  const [f] = validateReview([item({region: {x: 0, y: 10, width: 5, height: 5}})], audit);
  assert.equal(f.selector, undefined);
});
test('entrada que não é lista é recusada', () => {
  err(() => validateReview({}, audit), /parecer.*lista/i);
  err(() => validateLocations('x', audit), /localizações.*lista/i);
});
test('alternatives ausente ou vazio', () => {
  const {alternatives, ...rest} = item();
  err(() => validateReview([rest], audit), /^Error: Parecer item 0: alternatives/);
  err(() => validateReview([item({alternatives: []})], audit), /Parecer item 0: alternatives/);
});
test('índice do item na mensagem', () => {
  err(() => validateReview([item(), item({proposal: 'curto'})], audit), /Parecer item 1: proposal/);
});
test('heurística e severidade inválidas', () => {
  err(() => validateReview([item({heuristic: 11})], audit), /Parecer item 0: heuristic/);
  err(() => validateReview([item({heuristic: 1.5})], audit), /Parecer item 0: heuristic/);
  err(() => validateReview([item({usabilitySeverity: 'grave'})], audit), /Parecer item 0: usabilitySeverity/);
});
test('tela, estado, perfil, viewport inexistentes', () => {
  err(() => validateReview([item({screen: 'inexistente'})], audit), /Parecer item 0: screen/);
  err(() => validateReview([item({state: 'x'})], audit), /Parecer item 0: state/);
  err(() => validateReview([item({profile: 'x'})], audit), /Parecer item 0: profile/);
  err(() => validateReview([item({viewport: '10x10'})], audit), /Parecer item 0: viewport/);
});
test('cobertura com falha não é alvo válido', () => {
  err(() => validateReview([item({screen: 'quebrada'})], audit), /Parecer item 0: screen/);
  err(() => validateReview([item({screen: 'compra', state: 'passo-2'})], audit), /Parecer item 0: state/);
});
test('passo de jornada válido', () => {
  const [f] = validateReview([item({screen: 'compra', state: 'passo-1'})], audit);
  assert.equal(f.screen, 'compra');
});
test('region inválida', () => {
  err(() => validateReview([item({region: {}})], audit), /Parecer item 0: region/);
  err(() => validateReview([item({region: {selector: ''}})], audit), /Parecer item 0: region/);
  err(() => validateReview([item({region: {selector: 'a', x: 1, y: 1, width: 1, height: 1}})], audit), /Parecer item 0: region/);
  err(() => validateReview([item({region: {x: -1, y: 0, width: 1, height: 1}})], audit), /Parecer item 0: region/);
  err(() => validateReview([item({region: {x: 0, y: 0, width: 0, height: 1}})], audit), /Parecer item 0: region/);
  err(() => validateReview([item({region: {x: 0, y: 0, width: Infinity, height: 1}})], audit), /Parecer item 0: region/);
});
test('measured exige achado confirmado', () => {
  err(() => validateReview([item({measured: true})], audit), /Parecer item 0: measured/);
  err(() => validateReview([item({measured: true, relatedFindings: ['F-bbbbbbbb']})], audit), /Parecer item 0: measured/);
  err(() => validateReview([item({relatedFindings: ['F-zzzzzzzz']})], audit), /Parecer item 0: relatedFindings/);
  const [f] = validateReview([item({measured: true, relatedFindings: ['F-aaaaaaaa']})], audit);
  assert.equal(f.status, 'confirmed');
});
test('mensagens sem ponto-e-vírgula', () => {
  try {validateReview([item({observed: 'x'})], audit);} catch (e) {assert.ok(!e.message.includes(';'));}
});
test('localizações válidas', () => {
  const m = validateLocations([{findingId: 'F-aaaaaaaa', sourceLocation: 'src/a.tsx:12', note: 'n'}, {findingId: 'F-bbbbbbbb', sourceLocation: 'src/b.tsx:3'}], audit);
  assert.deepEqual(m.get('F-aaaaaaaa'), {sourceLocation: 'src/a.tsx:12', note: 'n'});
  assert.deepEqual(m.get('F-bbbbbbbb'), {sourceLocation: 'src/b.tsx:3'});
});
test('localização inválida', () => {
  err(() => validateLocations([{findingId: 'F-nada', sourceLocation: 'a.js:1'}], audit), /Localização item 0: findingId/);
  err(() => validateLocations([{findingId: 'F-aaaaaaaa', sourceLocation: 'a.js'}], audit), /Localização item 0: sourceLocation/);
  err(() => validateLocations([{findingId: 'F-aaaaaaaa', sourceLocation: 'a.js:1', note: 3}], audit), /Localização item 0: note/);
  err(() => validateLocations([{findingId: 'F-aaaaaaaa', sourceLocation: 'a.js:1'}, {findingId: 'F-aaaaaaaa', sourceLocation: 'b.js:2'}], audit), /Localização item 1: findingId.*duplicado/);
});
test('severidade não aceita chaves herdadas', () => {
  for (const s of ['constructor', 'toString', '__proto__']) err(() => validateReview([item({usabilitySeverity: s})], audit), /Parecer item 0: usabilitySeverity/);
});
test('expectedBehavior é opcional e, quando presente, exige texto de 20 caracteres', () => {
  assert.equal(validateReview([item()], audit)[0].expectedBehavior, undefined);
  assert.equal(validateReview([item({expectedBehavior: 'a pessoa encontra o botão na primeira tentativa'})], audit)[0].expectedBehavior, 'a pessoa encontra o botão na primeira tentativa');
  err(() => validateReview([item({expectedBehavior: 'curto'})], audit), /Parecer item 0: expectedBehavior precisa ter ao menos 20 caracteres/);
  err(() => validateReview([item({expectedBehavior: 7})], audit), /Parecer item 0: expectedBehavior precisa ser texto/);
});
test('sourceLocation aceita espaço no caminho e recusa caminho absoluto ou com ..', () => {
  for (const ok of ['Portal Web/Metas/Lista.aspx:12', 'src/a b/c.tsx:3', 'a.js:1']) {
    assert.equal(validateReview([item({sourceLocation: ok})], audit)[0].sourceLocation, ok);
    assert.equal(validateLocations([{findingId: 'F-aaaaaaaa', sourceLocation: ok}], audit).get('F-aaaaaaaa').sourceLocation, ok);
  }
  for (const bad of ['/srv/app/a.js:1', 'C:\\app\\a.js:1', '\\\\servidor\\a.js:1', '../fora/a.js:2', 'src/../../a.js:2', 'src\\..\\a.js:2', ' a.js:1', 'a.js:0', ':3']) {
    err(() => validateReview([item({sourceLocation: bad})], audit), /Parecer item 0: sourceLocation/);
    err(() => validateLocations([{findingId: 'F-aaaaaaaa', sourceLocation: bad}], audit), /Localização item 0: sourceLocation/);
  }
});
