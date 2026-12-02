import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {validatePedido} from '../pedido.mjs';
import {skillDir} from './fixtures.mjs';

const ler = f => fs.readFileSync(path.join(skillDir, f), 'utf8');

test('conversa: o SKILL.md aponta para o roteiro e o roteiro existe', () => {
  assert.match(ler('SKILL.md'), /## Modo conversa/); assert.match(ler('SKILL.md'), /\]\(references\/conversa\.md\)/); assert.ok(fs.existsSync(path.join(skillDir, 'references/conversa.md')));
});
test('conversa: o roteiro cobre a entrevista, o login por sinal e o resumo final, com os marcadores que o run.mjs emite', () => {
  const t = ler('references/conversa.md'); const run = ler('app/run.mjs');
  for (const termo of ['${CLAUDE_SKILL_DIR}/app/instalar.mjs', 'PRONTO', 'PENDENTE', 'FALTA', 'AskUserQuestion', 'run_in_background', 'Monitor', '--sinal', 'TaskStop', '--validar', '--pedido', '--saida', '${CLAUDE_SKILL_DIR}/app/run.mjs'])
    assert.ok(t.includes(termo), termo);
  for (const marcador of ['AGUARDANDO_LOGIN', 'FIM', 'BLOQUEIO', 'AVISO', 'CONTAGENS', 'FILAS', 'RELATORIO', 'PORTAL', 'MAPA', 'ETAPA']) { assert.ok(t.includes(marcador), `roteiro: ${marcador}`); assert.ok(run.includes(marcador), `run.mjs: ${marcador}`); }
});
test('conversa: o pedido de exemplo do roteiro é válido para o app', () => {
  const blocos = [...ler('references/conversa.md').matchAll(/```json\n([\s\S]*?)\n```/g)].map(m => JSON.parse(m[1]));
  assert.ok(blocos.length >= 1); for (const b of blocos) { const r = validatePedido(b); assert.equal(r.ok, true, (r.errors ?? []).join('; ')); }
});
test('conversa: o roteiro nunca pede senha, token ou cookie e diz o que fazer se a pessoa os informar', () => {
  const t = ler('references/conversa.md'); assert.match(t, /nunca peça senha, token ou cookie/i); assert.match(t, /não use/i);
});
test('conversa: as perguntas fechadas respeitam o limite do AskUserQuestion (até 4 perguntas por rodada)', () => {
  assert.match(ler('references/conversa.md'), /até 4 perguntas/);
});

test('conversa: o roteiro manda instalar sem pedir confirmação extra, e o instalador emite os marcadores citados', () => {
  const t = ler('references/conversa.md'); const inst = ler('app/instalar.mjs');
  assert.match(t, /sem pedir confirmação/i); assert.match(t, /INSTALANDO/);
  for (const m of ['PRONTO', 'PENDENTE', 'FALTA', 'INSTALANDO', 'INSTALADO']) assert.ok(inst.includes(m), m);
  assert.equal(JSON.parse(ler('package.json')).scripts.instalar, 'node app/instalar.mjs');
});
