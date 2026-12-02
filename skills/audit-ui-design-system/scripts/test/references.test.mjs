import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {skillRoot, DEFAULT_VIEWPORTS, validateDS, validateTargets} from '../core.mjs';
import {SIZE_ERROR} from '../images.mjs';
import {validateReview, validateLocations} from '../review.mjs';

const dir = path.join(skillRoot, 'references', 'heuristicas');
const SECTIONS = ['O que a heurística pede', 'O que observar na tela', 'O que conferir no código', 'Evidência a registrar',
  'Interpretações equivocadas comuns', 'Exemplo de achado bem escrito', 'Para estudar'];
// Produto fictício usado em todos os exemplos: sistema de gestão de metas.
const audit = {
  coverage: [
    {screen: 'metas-lista', state: 'inicial', profile: 'gestor', viewport: '1366x768', kind: 'screen', module: 'Metas', status: 'evaluated'},
    {screen: 'metas-lista', state: 'filtro-sem-resultado', profile: 'gestor', viewport: '1366x768', kind: 'screen', module: 'Metas', status: 'evaluated'},
    {screen: 'meta-edicao', state: 'inicial', profile: 'colaborador', viewport: '1366x768', kind: 'screen', module: 'Metas', status: 'evaluated'},
    {screen: 'meta-edicao', state: 'erro-validacao', profile: 'colaborador', viewport: '1366x768', kind: 'screen', module: 'Metas', status: 'evaluated'},
    {screen: 'painel-indicadores', state: 'inicial', profile: 'gestor', viewport: '1366x768', kind: 'screen', module: 'Indicadores', status: 'evaluated'},
    {screen: 'cadastrar-meta', state: 'journey', profile: 'colaborador', viewport: '1366x768', kind: 'journey', module: 'Metas', status: 'evaluated',
      steps: [{capture: 'formulario-vazio', status: 'evaluated'}, {capture: 'formulario-preenchido', status: 'evaluated'}, {capture: 'confirmacao', status: 'evaluated'}]}
  ],
  findings: [{id: 'F-1a2b3c4d', status: 'confirmed', category: 'consistency'}, {id: 'F-5e6f7a8b', status: 'confirmed', category: 'message'}]
};
const files = () => fs.readdirSync(dir).filter(f => /^h\d\d-.*\.md$/.test(f)).sort();
const sectionsOf = text => [...text.matchAll(/^## (.+)$/gm)].map(m => m[1].trim());
const section = (text, name) => text.split(/^## /m).find(s => s.startsWith(name + '\n')) ?? '';

test('dez roteiros, um por heurística, com as sete seções na ordem', () => {
  const list = files();
  assert.equal(list.length, 10);
  list.forEach((file, i) => {
    assert.match(file, new RegExp(`^h${String(i + 1).padStart(2, '0')}-`));
    assert.deepEqual(sectionsOf(fs.readFileSync(path.join(dir, file), 'utf8')), SECTIONS, file);
  });
});
test('exemplo de cada roteiro passa por validateReview e cita a própria heurística', () => {
  files().forEach((file, i) => {
    const block = section(fs.readFileSync(path.join(dir, file), 'utf8'), 'Exemplo de achado bem escrito').match(/```json\n([\s\S]*?)\n```/);
    assert.ok(block, `${file}: falta bloco json`);
    const items = JSON.parse(block[1]);
    const [finding] = validateReview(items, audit);
    assert.equal(finding.heuristic, i + 1, file);
    assert.ok(finding.expectedBehavior, `${file}: exemplo sem expectedBehavior`);
  });
});
test('cada roteiro cita Nielsen (1994) e um artigo do Nielsen Norman Group', () => {
  for (const file of files()) {
    const study = section(fs.readFileSync(path.join(dir, file), 'utf8'), 'Para estudar');
    assert.match(study, /Enhancing the explanatory power of usability heuristics/, file);
    assert.match(study, /https:\/\/www\.nngroup\.com\/articles\/[a-z-]+\//, file);
  }
});
test('roteiro h04 explica a ligação com a medição de consistência', () => {
  const text = fs.readFileSync(path.join(dir, files()[3]), 'utf8');
  assert.match(text, /consistency-variant/); assert.match(text, /measured/);
});
test('parecer e localizações de exemplo passam pelas validações', () => {
  const review = JSON.parse(fs.readFileSync(path.join(skillRoot, 'assets', 'parecer.example.json'), 'utf8'));
  assert.ok(validateReview(review, audit).length >= 2);
  const locations = JSON.parse(fs.readFileSync(path.join(skillRoot, 'assets', 'localizacoes.example.json'), 'utf8'));
  assert.ok(validateLocations(locations, audit).size >= 1);
});
test('contrato somente WCAG e perfil de cliente de exemplo são válidos', () => {
  const ds = validateDS(JSON.parse(fs.readFileSync(path.join(skillRoot, 'assets', 'design-system.sem-design-system.json'), 'utf8')));
  assert.equal(ds.components.length, 0);
  const profile = JSON.parse(fs.readFileSync(path.join(skillRoot, 'assets', 'client-profile.example', 'perfil.json'), 'utf8'));
  assert.ok(Array.isArray(profile.viewports) && typeof profile.userTestTemplate === 'string');
});
test('nenhum nome de cliente ou de pessoa nas referências, nos exemplos, nos scripts e no SKILL.md', () => {
  // Palavras montadas por partes para que o próprio teste não as carregue no pacote.
  const banned = new RegExp([['Mer', 'eo'], ['Iv', 'an'], ['Dani', 'ella'], ['Jord', 'ana'], ['Isab', 'ella']].map(p => `\\b${p.join('')}\\b`).join('|'), 'i');
  const walk = d => fs.readdirSync(d, {withFileTypes: true}).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  for (const file of [...walk(path.join(skillRoot, 'references')), ...walk(path.join(skillRoot, 'assets')), ...walk(path.join(skillRoot, 'scripts')), ...walk(path.join(skillRoot, 'app')), path.join(skillRoot, 'SKILL.md')]) {
    if (/\.(md|json|js|mjs|py|css|svg|html)$/.test(file)) assert.doesNotMatch(fs.readFileSync(file, 'utf8'), banned, file);
  }
});
test('description do SKILL.md cita as cinco expressões', () => {
  const description = fs.readFileSync(path.join(skillRoot, 'SKILL.md'), 'utf8').match(/^description: (.+)$/m)[1];
  for (const term of ['avaliação heurística de usabilidade', 'heurísticas de Nielsen', 'consistência entre telas', 'WCAG', 'design system']) assert.ok(description.includes(term), term);
  for (const file of ['SKILL.md', 'references/inputs.md', 'references/claude.md', 'references/fluxo.md']) assert.doesNotMatch(fs.readFileSync(path.join(skillRoot, file), 'utf8'), /node scripts\/audit\.mjs[^`]*--review/, file);
});
test('exemplos de targets e de contrato passam pelas validações', () => {
  validateTargets(JSON.parse(fs.readFileSync(path.join(skillRoot, 'assets', 'targets.example.json'), 'utf8')), path.join(skillRoot, 'assets'));
  validateDS(JSON.parse(fs.readFileSync(path.join(skillRoot, 'assets', 'design-system.example.json'), 'utf8')));
});
test('diretrizes de mensagem: ids citados pela verificação existem, textos em português e sem ponto-e-vírgula', async () => {
  const {MESSAGE_GUIDELINES, RUBRIC_ITEMS} = await import('../message-guidelines.mjs');
  assert.equal(RUBRIC_ITEMS.length, 12);
  for (const id of RUBRIC_ITEMS) assert.ok(MESSAGE_GUIDELINES[id], id);
  for (const [id, g] of Object.entries(MESSAGE_GUIDELINES)) {
    assert.ok(g.text.length > 40 && g.heuristic >= 1 && g.heuristic <= 10 && g.source.url.startsWith('https://www.nngroup.com/'), id);
    assert.doesNotMatch(g.text, /;/, id);
  }
  const source = fs.readFileSync(path.join(skillRoot, 'scripts', 'messages.mjs'), 'utf8');
  for (const id of source.matchAll(/'([ECFNV]-[A-Z]?\d)'/g)) assert.ok(MESSAGE_GUIDELINES[id[1]], id[1]);
  const doc = fs.readFileSync(path.join(skillRoot, 'references', 'mensagens.md'), 'utf8');
  for (const id of Object.keys(MESSAGE_GUIDELINES)) assert.ok(doc.includes('`' + id + '`'), 'mensagens.md cita ' + id);
});
test('package.py aceita só o alvo claude e não duplica a introdução do Claude', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pacote-'));
  const zip = path.join(tmp, 'skill.zip');
  const script = path.join(skillRoot, 'scripts', 'package.py');
  assert.notEqual(spawnSync('python3', [script, '--target', 'codex', '--output', zip]).status, 0);
  const run = spawnSync('python3', [script, '--target', 'claude', '--output', zip], {encoding: 'utf8'});
  assert.equal(run.status, 0, run.stderr);
  const read = spawnSync('python3', ['-c', 'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);print(z.read("audit-ui-design-system/SKILL.md").decode())', zip], {encoding: 'utf8'});
  assert.equal(read.stdout.split('## Executar no Claude').length - 1, 1);
  fs.rmSync(tmp, {recursive: true, force: true});
});
test('parecer.md: exemplo ruim é recusado no título e o corrigido é aceito', () => {
  const blocks = [...fs.readFileSync(path.join(skillRoot, 'references', 'parecer.md'), 'utf8').matchAll(/```json\n(\[[\s\S]*?)\n```/g)].map(m => JSON.parse(m[1]));
  assert.equal(blocks.length, 2);
  assert.throws(() => validateReview(blocks[0], audit), /Parecer item 0: title/);
  assert.equal(validateReview(blocks[1], audit).length, 1);
});
test('viewport padrão é 1366x768 na validação e na coleta', () => {
  assert.deepEqual(DEFAULT_VIEWPORTS, [{width: 1366, height: 768}]);
  assert.match(fs.readFileSync(path.join(skillRoot, 'scripts', 'audit.mjs'), 'utf8'), /const viewports = config\.viewports \?\? DEFAULT_VIEWPORTS;/);
  assert.match(fs.readFileSync(path.join(skillRoot, 'scripts', 'core.mjs'), 'utf8'), /config\.viewports \?\? DEFAULT_VIEWPORTS\)/);
});
test('mensagem de relatório acima de 16 MB sem ponto-e-vírgula e igual à documentada', () => {
  assert.equal(SIZE_ERROR, 'Relatório excede 16 MB mesmo após redução das capturas. Reduza o número de telas por execução.');
  assert.ok(fs.readFileSync(path.join(skillRoot, 'references', 'fluxo.md'), 'utf8').includes(SIZE_ERROR));
});
test('rubrica-mensagens.example.json passa na validação e gera conceito', async () => {
  const {validateRubric} = await import('../rubric.mjs');
  const items = JSON.parse(fs.readFileSync(path.join(skillRoot, 'assets', 'rubrica-mensagens.example.json'), 'utf8'));
  const audit = {coverage: [{screen: 'meta-edicao', state: 'erro-validacao', profile: 'colaborador', viewport: '1366x768', kind: 'screen', status: 'evaluated',
    messageList: {items: [{id: 'm1', kind: 'error', text: 'Valor inválido', masked: false}], invalidFields: []}}]};
  const r = validateRubric(items, audit);
  assert.equal(r.items[0].average, 2.75); assert.equal(r.items[0].grade, 'B');
  assert.throws(() => validateRubric([{...items[0], comments: {}}], audit), /justificar/);
  assert.throws(() => validateRubric([{...items[0], messageId: 'm9'}], audit), /m9/);
  assert.throws(() => validateRubric([{...items[0], scores: {...items[0].scores, 'E-V1': 5}}], audit), /E-V1/);
});
