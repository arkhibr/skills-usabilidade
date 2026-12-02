import test from 'node:test';
import assert from 'node:assert/strict';
import {reconPrompt, parecerPrompt} from '../prompts.mjs';

const pedido = {nome: 'Piloto Metas', cliente: 'Cliente Exemplo', objetivo: 'Decidir o que corrigir já', alvo: 'homologacao', urlBase: 'https://hml.exemplo.com.br',
  telas: '/metas e /metas/nova', jornadas: 'cadastrar meta', gravacao: 'nao', login: 'sso-mfa', perfis: ['gestor'], viewports: ['1366x768'],
  designSystem: {fonte: 'https://ds.exemplo', versao: '1.9.0', regras: 'nao'}, codigo: {tecnologias: ['Angular'], repositorio: ''}, perfilCliente: '/clientes/perfil', observacoes: ''};
const ctx = {pedido, runDir: '/saida/p1', skillDir: '/skill', scratchCollection: '/saida/p1/reconhecimento', collection: '/saida/p1/coleta', hasSource: true};

test('prompts: recon cita SKILL.md, referências, retratos e os dois arquivos de saída exatos', () => {
  const p = reconPrompt(ctx);
  for (const s of ['/skill/SKILL.md', '/skill/references/inputs.md', '/skill/references/fluxo.md', '/saida/p1/reconhecimento/snapshots', '/saida/p1/targets.json', '/saida/p1/design-system.audit.json'])
    assert.ok(p.includes(s), s);
  assert.match(p, /copiados dos retratos, nunca supostos/);
});
test('prompts: recon declara allowWrites só quando gravacao é sim', () => {
  assert.match(reconPrompt(ctx), /Não declare allowWrites/);
  assert.match(reconPrompt({...ctx, pedido: {...pedido, gravacao: 'sim'}}), /allowWrites: true/);
});
test('prompts: recon leva os dados do pedido (endereço, telas, perfis, design system)', () => {
  const p = reconPrompt(ctx);
  for (const s of ['https://hml.exemplo.com.br', '/metas e /metas/nova', 'gestor', 'https://ds.exemplo', '1366x768']) assert.ok(p.includes(s), s);
});
test('prompts: parecer cita parecer.md, heurísticas, audit.json e os arquivos de saída; localizações só com código', () => {
  const p = parecerPrompt(ctx);
  for (const s of ['/skill/references/parecer.md', '/skill/references/heuristicas/README.md', '/saida/p1/coleta/audit.json', '/saida/p1/parecer.json', '/saida/p1/localizacoes.json'])
    assert.ok(p.includes(s), s);
  assert.match(p, /todo item é hipótese salvo medido e confirmado/);
  assert.match(p, /seletor copiado do retrato/);
  assert.ok(!parecerPrompt({...ctx, hasSource: false}).includes('localizacoes.json'));
});
test('prompts: parecer com previousError inclui a mensagem literal e a instrução de corrigir só os itens recusados', () => {
  const p = parecerPrompt({...ctx, previousError: 'parecer[2].observed: mínimo de 20 caracteres'});
  assert.ok(p.includes('parecer[2].observed: mínimo de 20 caracteres'));
  assert.match(p, /corrija somente os itens recusados/i);
  assert.ok(!parecerPrompt(ctx).includes('corrija somente'));
});
test('prompts: recon diz que os perfis já estão autenticados e manda declarar só o id, sem login', () => {
  const p = reconPrompt({...ctx, pedido: {...pedido, perfis: ['gestor'], loginUrl: 'https://hml.exemplo.com.br/entrar'}});
  assert.match(p, /já estão autenticados/); assert.match(p, /apenas o id de cada perfil, sem login e sem passos de login/); assert.match(p, /loginURLPattern/); assert.ok(p.includes('https://hml.exemplo.com.br/entrar'));
  assert.match(reconPrompt({...ctx, pedido: {...pedido, perfis: []}}), /Não declare profiles/);
});
test('prompts: parecer com código manda ler candidatos.json antes de confirmar a linha', () => {
  assert.ok(parecerPrompt(ctx).includes('/saida/p1/candidatos.json'));
  assert.ok(!parecerPrompt({...ctx, hasSource: false}).includes('candidatos.json'));
});
test('prompts: recon explica que expectedURL é URL absoluta e não expressão regular', () => {
  assert.match(reconPrompt(ctx), /expectedURL.*URL absoluta.*nunca uma expressão regular/s);
});
test('prompts: recon com previousError traz a mensagem literal e pede para corrigir os arquivos', () => {
  const p = reconPrompt({...ctx, previousError: 'Tela a: expectedURL inválido'});
  assert.ok(p.includes('Tela a: expectedURL inválido')); assert.match(p, /corrija/i);
  assert.ok(!reconPrompt(ctx).includes('Corrija os arquivos'));
});
test('prompts: recon com mapa manda manter todas as telas do mapa e usar os caminhos de cliques nas jornadas', () => {
  const p = reconPrompt({...ctx, mapa: {telas: 12}});
  assert.ok(p.includes('/saida/p1/mapa-navegacao.json')); assert.match(p, /Mantenha todas as telas do mapa/); assert.match(p, /passos/);
  assert.ok(!reconPrompt(ctx).includes('mapa-navegacao.json'));
});
test('prompts: recon com mapa manda usar o campo idTela como id da tela', () => {
  assert.match(reconPrompt({...ctx, mapa: {telas: 3}}), /idTela/);
});
test('prompts: nenhum prompt menciona senha, token ou storageState', () => {
  for (const p of [reconPrompt(ctx), parecerPrompt(ctx)]) assert.doesNotMatch(p, /senha|token|storage/i);
});
