import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {formatarEvento, executar, resumoFinal} from '../run.mjs';
import {readRun} from '../runs.mjs';
import {writeJSON} from '../../scripts/core.mjs';
import {tmp, skillDir, pedidoBase} from './fixtures.mjs';

const pedidoOk = {...pedidoBase, urlBase: 'http://hml.exemplo.com.br', perfis: ['gestor']};
const cli = args => spawnSync(process.execPath, [path.join(skillDir, 'app/run.mjs'), ...args], {encoding: 'utf8'});

test('run: formatarEvento escreve uma linha por evento, com o caminho do sinal de login e o fim', () => {
  const ctx = {runDir: '/saida/p1'};
  assert.equal(formatarEvento({tipo: 'etapa', etapa: 'coleta', status: 'iniciada'}, ctx), 'ETAPA coleta iniciada');
  assert.equal(formatarEvento({tipo: 'etapa', etapa: 'coleta', status: 'falhou'}, ctx), 'ETAPA coleta falhou');
  assert.equal(formatarEvento({tipo: 'aguardando-login', perfil: 'gestor', url: 'http://x/entrar'}, ctx), 'AGUARDANDO_LOGIN perfil=gestor url=http://x/entrar sinal=/saida/p1/login-gestor.pronto');
  assert.equal(formatarEvento({tipo: 'log', linha: 'Explorando (nível 1): http://x/a'}, ctx), '  Explorando (nível 1): http://x/a');
  assert.equal(formatarEvento({tipo: 'fim', status: 'concluida'}, ctx), 'FIM status=concluida');
  assert.equal(formatarEvento({tipo: 'desconhecido'}, ctx), null);
});
test('run: executar valida o pedido, cria a execução e chama a esteira com a pasta e o id', async () => {
  const saida = tmp('app-run-'); let recebido;
  const r = await executar({pedido: pedidoOk, saida, skillDir, emit() {}, pipeline: async o => { recebido = o; return {status: 'concluida'}; }, writePortal() {}});
  assert.equal(recebido.outRoot, saida); assert.equal(recebido.id, r.id); assert.equal(r.runDir, path.join(saida, r.id));
  assert.equal(readRun(saida, r.id).pedido.perfis[0], 'gestor');
});
test('run: executar recusa pedido inválido listando os erros e não cria pasta de execução', async () => {
  const saida = tmp('app-run-');
  await assert.rejects(executar({pedido: {...pedidoOk, nome: ''}, saida, skillDir, emit() {}, pipeline: async () => ({}), writePortal() {}}), err => /nome/.test(err.message));
  assert.deepEqual(fs.readdirSync(saida), []);
});
test('run: resumoFinal lista bloqueios, avisos, contagens, filas na ordem do relatório e os caminhos', () => {
  const saida = tmp('app-run-'); const runDir = path.join(saida, 'p1'); fs.mkdirSync(path.join(runDir, 'final'), {recursive: true});
  writeJSON(path.join(runDir, 'final', 'audit.json'), {findings: [{lane: 'user-validation'}, {lane: 'simple'}, {lane: 'simple'}, {lane: 'untraced'}]});
  fs.writeFileSync(path.join(runDir, 'index.html'), 'x'); fs.writeFileSync(path.join(runDir, 'mapa-navegacao.md'), 'm');
  const linhas = resumoFinal(saida, runDir, {status: 'concluida', bloqueios: [], avisos: ['AZDO_TOKEN ausente'], contagens: {avaliadas: 5, parciais: 1, falhas: 0}});
  assert.ok(linhas.includes('AVISO AZDO_TOKEN ausente')); assert.ok(linhas.includes('CONTAGENS avaliadas=5 parciais=1 falhas=0'));
  assert.ok(linhas.includes('FILAS Correções rápidas=2 Decisões de design=0 Hipóteses para testar=1 Sem origem no código=1'));
  assert.ok(linhas.includes(`RELATORIO ${path.join(runDir, 'index.html')}`)); assert.ok(linhas.includes(`PORTAL ${path.join(saida, 'index.html')}`)); assert.ok(linhas.includes(`MAPA ${path.join(runDir, 'mapa-navegacao.md')}`));
  const bloq = resumoFinal(saida, runDir, {status: 'bloqueada', bloqueios: ['Chromium não encontrado'], contagens: undefined});
  assert.ok(bloq.includes('BLOQUEIO Chromium não encontrado')); assert.ok(!bloq.some(l => l.startsWith('RELATORIO')));
});
test('run: --validar aceita pedido bom com saída 0 e recusa pedido ruim com os erros e saída 1', () => {
  const dir = tmp('app-run-'); const bom = path.join(dir, 'bom.json'); const ruim = path.join(dir, 'ruim.json');
  writeJSON(bom, pedidoOk); writeJSON(ruim, {...pedidoOk, nome: '', profundidade: 9});
  const a = cli(['--validar', '--pedido', bom]); assert.equal(a.status, 0, a.stderr); assert.match(a.stdout, /^OK/m);
  const b = cli(['--validar', '--pedido', ruim]); assert.equal(b.status, 1); assert.match(b.stdout, /ERRO nome/); assert.match(b.stdout, /ERRO profundidade/);
});
test('run: sem --pedido ou com arquivo inexistente falha com mensagem clara, e --ajuda sai com 0', () => {
  assert.equal(cli([]).status, 1); assert.match(cli([]).stderr, /--pedido/);
  const r = cli(['--pedido', '/nao/existe.json', '--validar']); assert.equal(r.status, 1); assert.match(r.stderr, /não encontrado/);
  const h = cli(['--ajuda']); assert.equal(h.status, 0); assert.match(h.stdout, /--saida/); assert.match(h.stdout, /AGUARDANDO_LOGIN/);
});
