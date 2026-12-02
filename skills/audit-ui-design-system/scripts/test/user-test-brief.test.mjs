import test from 'node:test';
import assert from 'node:assert/strict';
import {renderUserTestBrief} from '../user-test-brief.mjs';

const f = (title, screen, extra = {}) => ({lane: 'user-validation', title, proposal: 'o botão ficar visível.', interpretation: 'o usuário não o encontra.', expectedBehavior: 'o usuário localiza o botão', validation: 'pedir que a pessoa salve a meta', screen, state: 'initial', profile: 'aluno', heuristic: 4, usabilitySeverity: 'medio', ...extra});
const result = {
  findings: [f('Meta sem rótulo', 'metas'), f('Meta sem prazo', 'metas', {profile: 'gestor'}), f('Competência confusa', 'jornada-comp'), {...f('Outro', 'metas'), lane: 'simple'}],
  coverage: [{module: 'Metas', title: 'Metas', screen: 'metas'}, {module: 'Competências', title: 'Jornada', screen: 'jornada-comp'}]};

test('um bloco por módulo, uma hipótese por achado e quatro lacunas', () => {
  const md = renderUserTestBrief(result, null);
  assert.equal((md.match(/^## Módulo /gm) ?? []).length, 2);
  assert.equal((md.match(/^- Se /gm) ?? []).length, 3);
  assert.equal((md.match(/\[LACUNA:/g) ?? []).length, 4);
  assert.match(md, /^- Se o botão ficar visível, então o usuário localiza o botão, porque o usuário não o encontra\.\n  - Como validar: pedir que a pessoa salve a meta\.$/m);
  assert.match(md, /^\*\*Objetivos do teste:\*\*\n\n- Verificar meta sem rótulo\n- Verificar meta sem prazo$/m);
  assert.ok(!md.includes('..'));
  assert.ok(!md.includes(';'));
});
test('modelo do cliente substitui o cabeçalho e lacuna de comportamento é marcada', () => {
  const r = {...result, findings: [f('X', 'metas', {expectedBehavior: undefined})]};
  const md = renderUserTestBrief(r, {userTestTemplate: '### Roteiro {modulo}'});
  assert.match(md, /^### Roteiro Metas$/m);
  assert.match(md, /\[LACUNA: comportamento esperado\]/);
});
test('achados sem módulo e ausência de hipóteses', () => {
  assert.match(renderUserTestBrief({findings: [f('Y', 'zzz')], coverage: []}, null), /^## Sem módulo$/m);
  assert.match(renderUserTestBrief({findings: [], coverage: []}, null), /Não há hipóteses para teste com usuários/);
});
test('trechos no meio da frase começam em minúscula, siglas são preservadas e a pontuação final sai', () => {
  const item = f('Qual é o prazo da meta?', 'metas', {proposal: 'Usar a variante com texto.', expectedBehavior: 'A pessoa conclui a tarefa!', interpretation: 'KPI no cabeçalho não é reconhecido…', validation: 'Pedir que a pessoa salve a meta?'});
  const md = renderUserTestBrief({findings: [item], coverage: []}, null);
  assert.match(md, /^- Se usar a variante com texto, então a pessoa conclui a tarefa, porque KPI no cabeçalho não é reconhecido\.$/m);
  assert.match(md, /^  - Como validar: Pedir que a pessoa salve a meta\.$/m);
  assert.match(md, /^- Verificar qual é o prazo da meta$/m);
  assert.ok(!md.includes('?.') && !md.includes('!,') && !md.includes('….'));
});
