import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePedido, reconTargets, telasDoMapa} from '../pedido.mjs';
import {validateTargets} from '../../scripts/core.mjs';

const base = {nome: 'Piloto Metas', alvo: 'homologacao', urlBase: 'https://hml.exemplo.com.br', gravacao: 'nao', viewports: ['1366x768']};

test('pedido: recusa homologação sem nome e sem endereço, listando os dois campos', () => {
  const r = validatePedido({alvo: 'homologacao'});
  assert.equal(r.ok, false);
  assert.ok(r.errors.some(e => e.includes('nome')));
  assert.ok(r.errors.some(e => e.includes('urlBase')));
});
test('pedido: aceita somente-codigo sem urlBase', () => {
  assert.equal(validatePedido({nome: 'Só código', alvo: 'somente-codigo'}).ok, true);
});
test('pedido: aceita pedido completo e normaliza listas ausentes', () => {
  const r = validatePedido(base);
  assert.equal(r.ok, true);
  assert.deepEqual(r.pedido.perfis, []);
  assert.deepEqual(r.pedido.codigo.tecnologias, []);
});
test('pedido: recusa viewport fora do formato LxA', () => {
  const r = validatePedido({...base, viewports: ['1366x768', 'grande']});
  assert.equal(r.ok, false);
  assert.ok(r.errors.some(e => e.includes('viewports')));
});
test('pedido: recusa campo senha ou password em qualquer nível', () => {
  assert.equal(validatePedido({...base, senha: 'x'}).ok, false);
  assert.equal(validatePedido({...base, designSystem: {fonte: 'a', password: 'x'}}).ok, false);
});
test('pedido: recusa alvo e gravação desconhecidos', () => {
  assert.equal(validatePedido({...base, alvo: 'outro'}).ok, false);
  assert.equal(validatePedido({...base, gravacao: 'talvez'}).ok, false);
});

test('pedido: reconTargets monta uma tela por caminho ou URL informado e passa na validação do targets', () => {
  const t = reconTargets({urlBase: 'https://hml.exemplo.com.br', telas: '/metas e /metas/nova, https://outro.com.br/x', viewports: ['1440x900']});
  assert.deepEqual(t.screens.map(s => s.url), ['https://hml.exemplo.com.br/metas', 'https://hml.exemplo.com.br/metas/nova', 'https://outro.com.br/x']);
  assert.deepEqual(t.viewports, [{width: 1440, height: 900}]);
  assert.doesNotThrow(() => validateTargets(structuredClone(t)));
});
test('pedido: reconTargets sem telas usa o endereço base e viewport padrão 1366x768', () => {
  const t = reconTargets({urlBase: 'https://hml.exemplo.com.br', telas: '', viewports: []});
  assert.equal(t.screens.length, 1); assert.equal(t.screens[0].url, 'https://hml.exemplo.com.br/');
  assert.deepEqual(t.viewports, [{width: 1366, height: 768}]);
});

test('pedido: repositorio aceita URL do Azure DevOps ou caminho absoluto e recusa outro host ou opção de git', () => {
  for (const ok of ['', 'https://dev.azure.com/org/proj/_git/repo', '/Users/x/repos/portal']) assert.equal(validatePedido({...base, codigo: {repositorio: ok}}).ok, true, ok);
  for (const ruim of ['https://evil.example/x.git', '--upload-pack=touch /tmp/x', 'http://dev.azure.com/org/p/_git/r', 'git@github.com:x/y.git']) {
    const r = validatePedido({...base, codigo: {repositorio: ruim}}); assert.equal(r.ok, false, ruim); assert.ok(r.errors.some(e => e.includes('repositorio')));
  }
});

test('pedido: reconTargets preenche expectedURL só onde o endereço final difere do digitado', () => {
  const t = reconTargets({urlBase: 'https://www.exemplo.com.br', telas: '/a /b', viewports: []}, {'https://www.exemplo.com.br/a': 'https://exemplo.com.br/a', 'https://www.exemplo.com.br/b': 'https://www.exemplo.com.br/b'});
  assert.equal(t.screens[0].expectedURL, 'https://exemplo.com.br/a'); assert.equal('expectedURL' in t.screens[1], false);
  assert.doesNotThrow(() => validateTargets(structuredClone(t)));
});

test('pedido: loginUrl é opcional, aceita URL http(s) e recusa texto solto', () => {
  assert.equal(validatePedido({...base, loginUrl: ''}).ok, true);
  assert.equal(validatePedido({...base, loginUrl: 'https://app.exemplo.com.br/entrar'}).pedido.loginUrl, 'https://app.exemplo.com.br/entrar');
  const r = validatePedido({...base, loginUrl: 'entrar'}); assert.equal(r.ok, false); assert.ok(r.errors.some(e => e.includes('loginUrl')));
});
test('pedido: reconTargets com perfis declara cada perfil com a sessão e liga as telas a todos', () => {
  const t = reconTargets({urlBase: 'https://hml.exemplo.com.br', telas: '/a', viewports: [], perfis: ['gestor', 'colab']}, {}, {sessoesDir: '/tmp/sessoes-x'});
  assert.deepEqual(t.profiles, [{id: 'gestor', storageState: '/tmp/sessoes-x/gestor.json'}, {id: 'colab', storageState: '/tmp/sessoes-x/colab.json'}]);
  assert.deepEqual(t.screens[0].profiles, ['gestor', 'colab']); assert.doesNotThrow(() => validateTargets(structuredClone(t)));
  assert.equal('profiles' in reconTargets({urlBase: 'https://x.com.br', telas: '', viewports: [], perfis: []}), false);
});
test('pedido: perfis viram nome de arquivo e só aceitam letras, números, hífen e sublinhado', () => {
  assert.equal(validatePedido({...base, perfis: ['gestor', 'colab-2', 'rh_admin']}).ok, true);
  for (const ruim of ['../x', 'a/b', 'Gestor RH', '', 'x'.repeat(41)]) { const r = validatePedido({...base, perfis: ['ok', ruim]}); assert.equal(r.ok, ruim === '', ruim); if (ruim !== '') assert.ok(r.errors.some(e => e.includes('perfis')), ruim); }
});

test('pedido: exploração tem padrão desligado, profundidade 3 e máximo de 25 telas', () => {
  const p = validatePedido(base).pedido; assert.deepEqual([p.explorar, p.profundidade, p.maxTelas], [false, 3, 25]);
  const q = validatePedido({...base, explorar: true, profundidade: 4, maxTelas: 40}).pedido; assert.deepEqual([q.explorar, q.profundidade, q.maxTelas], [true, 4, 40]);
});
test('pedido: profundidade de 1 a 6 e máximo de telas de 1 a 100, inteiros', () => {
  for (const ruim of [{profundidade: 0}, {profundidade: 7}, {profundidade: 'x'}, {profundidade: 2.5}, {maxTelas: 0}, {maxTelas: 101}, {maxTelas: 'muitas'}]) {
    const r = validatePedido({...base, explorar: true, ...ruim}); assert.equal(r.ok, false, JSON.stringify(ruim)); assert.ok(r.errors.some(e => /profundidade|maxTelas/.test(e)));
  }
});
const mapa = {telas: [
  {id: 'n1', url: 'https://h.com/', titulo: 'Início', profundidade: 0, pai: null, rotulo: 'Início', via: 'semente', passos: []},
  {id: 'n2', url: 'https://h.com/metas', titulo: 'Metas', profundidade: 1, pai: 'n1', rotulo: 'Metas', via: 'link', passos: []},
  {id: 'n3', url: 'https://h.com/metas', titulo: 'Metas', profundidade: 2, pai: 'n2', rotulo: 'Detalhes', via: 'clique', passos: [{action: 'click', selector: '#t2'}]},
  {id: 'n5', url: 'https://h.com/relatorios', titulo: 'Relatórios', profundidade: 1, pai: 'n1', rotulo: 'Relatórios', via: 'link', passos: []},
  {id: 'n4', url: 'https://h.com/relatorios/mensal', titulo: 'Mensal', profundidade: 2, pai: 'n5', rotulo: 'Mensal', via: 'link', passos: []}]};
test('pedido: telasDoMapa agrupa por URL, cria estados para os cliques e passa na validação do targets', () => {
  const t = telasDoMapa(mapa); assert.equal(t.length, 4);
  assert.deepEqual(t.map(x => x.id), ['inicio', 'metas', 'relatorios', 'relatorios-mensal']); assert.deepEqual(t.map(x => x.module), ['Início', 'Metas', 'Relatórios', 'Relatórios']);
  assert.deepEqual(t[1].states, [{id: 'inicial', steps: []}, {id: 'detalhes', steps: [{action: 'click', selector: '#t2'}]}]); assert.equal('states' in t[0], false);
  assert.doesNotThrow(() => validateTargets({screens: structuredClone(t)}));
});
test('pedido: reconTargets com mapa usa as telas do mapa e liga os perfis a todas', () => {
  const t = reconTargets({urlBase: 'https://h.com', telas: '/ignorada', viewports: [], perfis: ['gestor']}, {}, {sessoesDir: '/tmp/s', mapa});
  assert.deepEqual(t.screens.map(x => x.id), ['inicio', 'metas', 'relatorios', 'relatorios-mensal']); assert.deepEqual(t.screens[0].profiles, ['gestor']); assert.doesNotThrow(() => validateTargets(structuredClone(t)));
});
