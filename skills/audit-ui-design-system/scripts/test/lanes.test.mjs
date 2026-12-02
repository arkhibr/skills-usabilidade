import test from 'node:test';
import assert from 'node:assert/strict';
import {assignLane} from '../lanes.mjs';
import {classifyChange} from '../core.mjs';

const contrast = extra => {
  const f = {rule: 'color-contrast', component: 'btn', status: 'confirmed', ...extra};
  return {...f, change: classifyChange(f, {consumers: {btn: ['a.css']}})};
};
test('hipótese vai para validação com usuários mesmo localizada', () => {
  assert.equal(assignLane({...contrast({sourceLocation: 'a.css:3'}), status: 'hypothesis'}), 'user-validation');
});
test('confirmado sem sourceLocation fica sem rastreio', () => assert.equal(assignLane(contrast({})), 'untraced'));
test('contraste confirmado, localizado e de consumidor único é correção simples', () => assert.equal(assignLane(contrast({sourceLocation: 'a.css:3'})), 'simple'));
test('escopo global-token é decisão de design', () => assert.equal(assignLane(contrast({sourceLocation: 'a.css:3', scope: 'global-token'})), 'design-decision'));
test('JavaScript confirmado e localizado é decisão de design', () => {
  const f = {rule: 'behavior-click', component: 'btn', status: 'confirmed', sourceLocation: 'a.js:9'};
  assert.equal(assignLane({...f, change: classifyChange(f, null)}), 'design-decision');
});
