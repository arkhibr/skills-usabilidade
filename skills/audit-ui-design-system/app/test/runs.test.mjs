import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {newRunId, createRun, readRun, updateEstado, listRuns, duplicateRun} from '../runs.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'app-runs-'));
const pedido = (nome = 'Piloto') => ({nome, alvo: 'somente-codigo', perfis: [], viewports: [], codigo: {tecnologias: []}, designSystem: {}});

test('runs: newRunId segue pAAAAMMDDhhmmss + 4 letras', () => {
  assert.match(newRunId(new Date('2026-10-28T09:05:03')), /^p20261028090503[a-z]{4}$/);
});
test('runs: createRun grava pedido.json e estado.json com status criada', () => {
  const root = tmp(); const {id, dir} = createRun(root, pedido());
  assert.ok(fs.existsSync(path.join(dir, 'pedido.json')));
  assert.equal(readRun(root, id).estado.status, 'criada');
  assert.deepEqual(readRun(root, id).estado.bloqueios, []);
});
test('runs: nome com acento, barra e 200+ caracteres gera id e pasta válidos e preserva o nome', () => {
  const root = tmp(); const nome = 'Avaliação / Metas '.repeat(20);
  const {id, dir} = createRun(root, pedido(nome));
  assert.match(id, /^p\d{14}[a-z]{4}$/); assert.equal(path.dirname(dir), root);
  assert.equal(readRun(root, id).pedido.nome, nome);
});
test('runs: createRun cria a pasta de saída inexistente', () => {
  const root = path.join(tmp(), 'a', 'b'); createRun(root, pedido());
  assert.ok(fs.existsSync(root));
});
test('runs: createRun em pasta somente leitura lança erro com o caminho', {skip: process.getuid?.() === 0}, () => {
  const root = tmp(); fs.chmodSync(root, 0o500);
  try { assert.throws(() => createRun(root, pedido()), err => err.message.includes(root)); }
  finally { fs.chmodSync(root, 0o700); }
});
test('runs: updateEstado mescla o patch e mantém o resto', () => {
  const root = tmp(); const {id} = createRun(root, pedido());
  updateEstado(root, id, {status: 'em-execucao', etapa: 'coleta'});
  const e = readRun(root, id).estado;
  assert.equal(e.status, 'em-execucao'); assert.equal(e.etapa, 'coleta'); assert.ok(e.criadoEm);
});
test('runs: duplicateRun cria id novo com o mesmo pedido e status criada', () => {
  const root = tmp(); const a = createRun(root, pedido('Original'));
  updateEstado(root, a.id, {status: 'bloqueada'});
  const b = duplicateRun(root, a.id);
  assert.notEqual(a.id, b.id);
  assert.equal(readRun(root, b.id).pedido.nome, 'Original');
  assert.equal(readRun(root, b.id).estado.status, 'criada');
});
test('runs: listRuns ordena do mais recente ao mais antigo e ignora subpastas sem estado.json', () => {
  const root = tmp();
  const a = createRun(root, pedido('Antiga')); updateEstado(root, a.id, {criadoEm: '2026-10-01T10:00:00.000Z'});
  const b = createRun(root, pedido('Nova')); updateEstado(root, b.id, {criadoEm: '2026-10-20T10:00:00.000Z', status: 'concluida'});
  fs.writeFileSync(path.join(root, b.id, 'index.html'), '<html></html>');
  fs.mkdirSync(path.join(root, 'lixo'));
  const lista = listRuns(root);
  assert.deepEqual(lista.map(r => r.nome), ['Nova', 'Antiga']);
  assert.equal(lista[0].relatorio, path.join(root, b.id, 'index.html'));
  assert.equal(lista[1].relatorio, undefined);
});
