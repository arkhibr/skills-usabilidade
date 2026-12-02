import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import axe from 'axe-core';
import {renderSelfContained, prepareImages, REPORT_LIMIT, SIZE_ERROR} from '../images.mjs';
import {renderMarkdown, renderCSV} from '../report.mjs';
import {classifyChange, finalizeFindings} from '../core.mjs';

const browserAvailable = fs.existsSync(process.env.AUDIT_BROWSER_EXECUTABLE ?? chromium.executablePath());
const launch = () => chromium.launch({headless: true, ...(process.env.AUDIT_BROWSER_EXECUTABLE ? {executablePath: process.env.AUDIT_BROWSER_EXECUTABLE} : {}),
  args: process.env.AUDIT_BROWSER_ARGS ? JSON.parse(process.env.AUDIT_BROWSER_ARGS) : []});
// PNG RGB sintético: pixel(x, y) -> [r, g, b]. level 0 grava sem compressão (tamanho previsível).
function png(width, height, pixel, level = 9) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) raw.set(pixel(x, y), y * (width * 3 + 1) + 1 + x * 3);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, {level})), chunk('IEND', Buffer.alloc(0))]);
}
const text = 'texto com mais de vinte caracteres para a cadeia';
const base = {category: 'design-system', status: 'confirmed', severity: 'serious', profile: 'gestor', viewport: '1366x768', state: 'inicial',
  change: {types: ['CSS'], level: 'low', confidence: 'medium', scope: 'local', reasons: ['Ajuste local'], note: 'Estimativa'}, recommendation: 'Ajustar a cor', impact: 'Leitura difícil'};
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-audit-report-'));
  const screens = path.join(root, 'screens'); fs.mkdirSync(screens);
  const colors = {a: [220, 230, 245], b: [245, 225, 210], c: [215, 240, 220], d: [240, 240, 200], e: [230, 215, 240]};
  for (const [id, rgb] of Object.entries(colors)) fs.writeFileSync(path.join(screens, id.repeat(16) + '.png'), png(400, 300, () => rgb));
  const shot = id => `screens/${id.repeat(16)}.png`;
  const row = (screen, module, title, id) => ({kind: 'screen', module, title, screen, state: 'inicial', profile: 'gestor', viewport: '1366x768', status: 'evaluated', screenshot: shot(id), pageHeight: 300, snapshot: null});
  const cadastro = {...row('metas-cadastro', 'Metas', 'Cadastrar meta', 'b'), messages: {total: 1, byKind: {error: 1}, invalidFieldsWithoutMessage: 1},
    messageList: {items: [{id: 'm1', kind: 'error', presentation: 'toast', role: 'alert', text: 'Erro 422: falha na validação', masked: false, selector: '#toast', box: {x: 10, y: 10, width: 200, height: 40}, actions: [], field: null}],
      invalidFields: [{selector: '#peso', name: 'Peso da meta', hasMessage: false}]}};
  const coverage = [row('metas-lista', 'Metas', 'Lista de metas', 'a'), cadastro, row('okr-painel', 'OKR', 'Painel de OKR', 'c'),
    {kind: 'journey', module: 'OKR', title: 'Criar ciclo', screen: 'okr-ciclo', state: 'journey', profile: 'gestor', viewport: '1366x768', status: 'evaluated',
      steps: [{capture: 'passo-1', screenshot: shot('d'), snapshot: null, status: 'evaluated', pageHeight: 300}, {capture: 'passo-2', screenshot: shot('e'), snapshot: null, status: 'evaluated', pageHeight: 300}]}];
  const findings = [
    {...base, id: 'F-00000001', category: 'usability', rule: 'heuristic-4', status: 'hypothesis', severity: 'moderate', lane: 'user-validation', screen: 'metas-cadastro',
      title: 'Rótulos do formulário divergem do restante do sistema', heuristic: 4, usabilitySeverity: 'medio', region: {x: 20, y: 10, width: 120, height: 30}, screenshot: shot('b'), pageHeight: 300,
      observed: text, interpretation: text, heuristicRationale: text, alternatives: ['Regra de negócio do módulo'], proposal: text, validation: text, learning: text},
    {...base, id: 'F-00000002', rule: 'ds-token-literal', lane: 'simple', screen: 'metas-cadastro', title: 'Botão primário fora do azul do design system', selector: '.btn',
      box: {x: 60, y: 120, width: 80, height: 30}, screenshot: shot('b'), pageHeight: 300, sourceLocation: 'metas.css:42', actual: {color: '#1a73e8'}, expected: {color: '#0b5cad'}},
    {...base, id: 'F-00000003', rule: 'ds-unknown-component', status: 'needs-review', lane: 'design-decision', title: 'Componente local fora do catálogo',
      sourceLocation: 'Metas.aspx:10', screen: undefined, state: undefined, profile: undefined, viewport: undefined, change: {...base.change, types: ['Design-system'], level: 'indeterminate'}},
    {...base, id: 'F-00000004', rule: 'label', lane: 'untraced', screen: 'metas-lista', title: 'Campo de busca sem rótulo', selector: '#busca', screenshot: shot('a'), pageHeight: 300},
    {...base, id: 'F-00000005', category: 'consistency', rule: 'consistency-variant:button', heuristic: 4, lane: 'simple', screen: 'okr-painel', title: 'Variação visual em button.btn-primary',
      consistencyGroup: 'g1', affectedScreens: ['okr-painel', 'metas-lista'], box: {x: 200, y: 200, width: 60, height: 30}, screenshot: shot('c'), pageHeight: 300, sourceLocation: 'okr.css:7'},
    {...base, id: 'F-00000006', rule: 'label', lane: 'untraced', screen: 'okr-ciclo', state: 'passo-2', title: 'Campo do ciclo sem rótulo', box: {x: 30, y: 40, width: 100, height: 20}, screenshot: shot('e'), pageHeight: 300},
    {...base, id: 'F-00000007', category: 'message', rule: 'message-technical-code', status: 'needs-review', severity: 'moderate', lane: 'untraced', screen: 'metas-cadastro', heuristic: 9,
      title: 'Mensagem com código ou termo técnico', selector: '#toast', box: {x: 180, y: 240, width: 200, height: 40}, screenshot: shot('b'), pageHeight: 300,
      messageKind: 'error', messagePresentation: 'toast', messageGuidelines: ['E-C1'], change: {...base.change, types: ['Content'], level: 'indeterminate'}}];
  const result = {schemaVersion: '1.0', generatedAt: '2026-10-25T12:00:00.000Z', designSystem: {name: 'DS Fixture'}, findings, coverage,
    groups: [{id: 'grp', findings: ['F-00000002', 'F-00000004', 'F-00000006']}],
    consistency: {groups: [{id: 'g1', role: 'button', key: 'button.btn-primary', viewport: '1366x768', dominant: 's1', variants: [
      {signature: 's1', styles: {color: 'rgb(255, 255, 255)', 'background-color': 'rgb(11, 92, 173)', 'font-size': '14px'}, screens: ['metas-lista'], count: 3, tokenMatch: 'color-primary'},
      {signature: 's2', styles: {color: 'rgb(255, 255, 255)', 'background-color': 'rgb(26, 115, 232)', 'font-size': '14px'}, screens: ['okr-painel'], count: 1, tokenMatch: null}]}]},
    designSystemReview: [], warnings: ['Aviso de teste'], limitations: ['Limitação de teste'], clientProfile: null,
    messageRubric: {items: [{screen: 'metas-cadastro', state: 'inicial', profile: 'gestor', viewport: '1366x768', messageId: 'm1', text: 'Erro 422: falha na validação', kind: 'error',
      scores: {'E-V1': 2, 'E-V2': 3, 'E-V3': 1.5, 'E-V4': null, 'E-C1': 1, 'E-C2': 1.5, 'E-C3': 1, 'E-C4': 3, 'E-E1': null, 'E-E2': 3, 'E-E3': 1, 'E-E4': 1}, comments: {}, applicable: 10, average: 1.8, grade: 'C'}],
      byGuideline: {'E-V1': 2, 'E-V2': 3, 'E-V3': 1.5, 'E-V4': null, 'E-C1': 1, 'E-C2': 1.5, 'E-C3': 1, 'E-C4': 3, 'E-E1': null, 'E-E2': 3, 'E-E3': 1, 'E-E4': 1}, average: 1.8, grade: 'C'}};
  return {root, screens, result};
}

test('relatório: navegação por módulo, tela, jornada, marcadores, filtros e acessibilidade', {skip: !browserAvailable, timeout: 90000}, async () => {
  const {root, screens, result} = fixture();
  const file = path.join(root, 'report.html');
  fs.writeFileSync(file, await renderSelfContained(result, {screensDir: screens}));
  const browser = await launch();
  try {
    const page = await browser.newPage({viewport: {width: 1440, height: 1000}}); const errors = []; page.on('pageerror', e => errors.push(e.message));
    const external = []; page.on('request', r => { if (!/^(file|data):/.test(r.url())) external.push(r.url()); });
    await page.goto(pathToFileURL(file).href);
    assert.equal(await page.locator('[data-module]').count(), 2);
    const tree = page.getByRole('navigation', {name: 'Módulos e telas'});
    await tree.getByRole('button', {name: /Lista de metas/}).click();
    const first = await page.locator('#shot').getAttribute('src');
    await tree.getByRole('button', {name: /Cadastrar meta/}).click();
    assert.notEqual(await page.locator('#shot').getAttribute('src'), first);
    assert(await page.locator('#shot').evaluate(img => img.complete && img.naturalWidth === 400));
    assert.deepEqual(await page.locator('.bar > *').evaluateAll(els => els.map(e => e.className)), ['filters', 'lanes']);
    assert.deepEqual(await page.locator('.lane-chip').evaluateAll(cs => cs.map(c => c.textContent.replace(/^\d+\s*/, ''))), ['Correções rápidas', 'Decisões de design', 'Hipóteses para testar', 'Sem origem no código']);
    const xs = await page.evaluate(() => [document.querySelector('.filters').getBoundingClientRect().left, document.querySelector('.lanes').getBoundingClientRect().left]);
    assert(xs[0] < xs[1], xs.join());
    assert((await page.locator('#f-heuristic option').allTextContents()).includes('H4 · Consistência e padrões'));
    await page.getByRole('button', {name: /^Achado 1: /}).click();
    const panel = page.locator('#panel');
    for (const label of ['Observado', 'Interpretação', 'Heurística', 'Outras explicações', 'Proposta', 'Como validar', 'Para aprender']) assert.equal(await panel.locator('dt', {hasText: new RegExp('^' + label + '$')}).count(), 1, label);
    // marcador posicionado pela região em pixels da captura (20 / 400 = 5%)
    assert.equal(await page.getByRole('button', {name: /^Achado 1: /}).evaluate(m => m.style.left), '5%');
    const name = 'Achado 1: Rótulos do formulário divergem do restante do sistema — Hipóteses para testar';
    assert.equal(await page.getByRole('button', {name, exact: true}).getAttribute('title'), name);
    await page.locator('#f-severity').selectOption('h:medio');
    assert.deepEqual(await page.locator('.marker').evaluateAll(ms => ms.map(m => m.dataset.id)), ['F-00000001']);
    await page.locator('#f-severity').selectOption('serious');
    assert.deepEqual(await page.locator('.marker').evaluateAll(ms => ms.map(m => m.dataset.id)), ['F-00000002']);
    await page.locator('#f-severity').selectOption('');
    await page.getByRole('button', {name: /^Achado 2: /}).click();
    assert.match(await panel.textContent(), /metas\.css:42/);
    assert.match(await panel.textContent(), /Ver as outras 2 telas com o mesmo problema/);
    await page.getByRole('button', {name: /Correções rápidas/}).first().click();
    const colors = await page.locator('.marker:visible').evaluateAll(ms => ms.map(m => getComputedStyle(m).backgroundColor));
    assert(colors.length > 0); assert(colors.every(c => c === 'rgb(46, 125, 79)'), colors.join());
    await page.getByRole('button', {name: /Correções rápidas/}).first().click();
    await tree.getByRole('button', {name: /Criar ciclo/}).click();
    await page.locator('#step').selectOption('passo-2');
    assert.match(await page.locator('#shot').getAttribute('src'), /^data:image\/png/);
    assert.equal(await page.getByRole('button', {name: /^Achado 1: Campo do ciclo/}).count(), 1);
    await tree.getByRole('button', {name: /Achados de código/}).click();
    assert.match(await page.locator('#stage').textContent(), /Componente local fora do catálogo/);
    await page.getByRole('button', {name: /Painel de OKR/}).click();
    await page.getByRole('button', {name: /^Achado 1: Variação visual/}).click();
    await page.getByRole('button', {name: 'Ver a outra tela com o mesmo problema ›'}).click();
    assert.equal(await page.locator('#others-list button').textContent(), 'Lista de metas');
    await page.addScriptTag({content: axe.source});
    const checks = await page.evaluate(() => window.axe.run(document, {runOnly: {type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']}}));
    assert.equal(checks.violations.length, 0, JSON.stringify(checks.violations.map(v => [v.id, v.nodes.map(n => n.target)])));
    await page.screenshot({path: path.join(root, 'report-preview.png'), fullPage: true});
    await page.locator('body').focus(); let reached = false;
    for (let i = 0; i < 120 && !reached; i++) { await page.keyboard.press('Tab'); reached = await page.evaluate(() => document.activeElement?.classList.contains('marker')); }
    assert(reached, 'Tab não alcançou marcador');
    assert.deepEqual(errors, []); assert.deepEqual(external, []);
    console.log(JSON.stringify({preview: path.join(root, 'report-preview.png'), report: file}));
  } finally {await browser.close();}
});

test('summary.md sem ponto-e-vírgula e com rótulos em português', () => {
  const {result} = fixture();
  const md = renderMarkdown({...result, findings: result.findings.map(f => ({...f, change: classifyChange(f, null)}))});
  assert.ok(!md.includes(';'), md.split('\n').find(l => l.includes(';')));
  for (const word of ['confirmed', 'needs-review', 'hypothesis', 'serious', 'moderate', 'indeterminate', 'HTML-attributes', 'Design-system']) assert.ok(!md.includes(word), word);
  assert.match(md, /Achados: 4 confirmados, 2 pendentes de revisão e 1 hipótese\./);
  assert.match(md, /### F-00000001 — Rótulos do formulário divergem do restante do sistema\n\n- Evidência: hipótese\. Severidade: moderada\. Severidade heurística: média, previsão do avaliador\./);
  assert.match(md, /### F-00000002 [^\n]*\n\n- Evidência: confirmada\. Severidade: alta\./);
  assert.match(md, /- Mudança sugerida: CSS\. Complexidade: baixa\. Confiança: média\./);
  assert.match(md, /## Mensagens\n\nMensagens inventariadas: 1\. Erro: 1\. Campos marcados com erro sem texto associado: 1\./);
  assert.match(md, /Média geral 1,8, conceito C/);
  assert.match(md, /- Diretrizes de mensagem: E-C1 \(/);
  assert.ok(!renderCSV(result).includes(';'));
});
test('textos de complexidade e de achado ausente sem ponto-e-vírgula', () => {
  const variants = [{rule: 'label', component: 'btn', scope: 'shared-component'}, {rule: 'label', component: 'btn', sourceLocation: 'a.css:1'}, {rule: 'label'}];
  const consumers = {consumers: {btn: ['a.tsx', 'b.tsx']}};
  for (const f of variants) for (const index of [null, consumers]) { const c = classifyChange(f, index); for (const t of [...c.reasons, c.note]) assert.ok(!t.includes(';'), t); }
  const {absentFromCurrent} = finalizeFindings([], null, [{fingerprint: 'x'}]);
  assert.ok(!absentFromCurrent[0].note.includes(';'));
});

// Captura sintética de 1 MB: PNG sem compressão com ruído leve (JPEG reduz bem, mas não indefinidamente).
function bigScreens(count) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-audit-size-')); const screens = path.join(root, 'screens'); fs.mkdirSync(screens);
  let seed = 7; const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const master = path.join(root, 'master.png');
  fs.writeFileSync(master, png(600, 583, (x, y) => [x % 256, y % 256, Math.floor(rand() * 256)], 0));
  const files = Array.from({length: count}, (_, i) => `screens/${String(i).padStart(16, '0')}.png`);
  for (const f of files) fs.linkSync(master, path.join(root, f));
  const result = {generatedAt: '2026-10-25T12:00:00.000Z', designSystem: {name: 'Tamanho'}, findings: [], groups: [], designSystemReview: [], warnings: [], limitations: [],
    coverage: files.map((screenshot, i) => ({kind: 'screen', module: 'M', screen: 's' + i, state: 'inicial', profile: 'anonimo', viewport: '1366x768', status: 'evaluated', screenshot}))};
  return {screens, result, size: fs.statSync(master).size};
}
test('relatório: 40 capturas de 1 MB cabem em 16 MB via JPEG', {skip: !browserAvailable, timeout: 180000}, async () => {
  const {screens, result, size} = bigScreens(40);
  assert(size >= 1024 * 1024);
  const html = await renderSelfContained(result, {screensDir: screens});
  assert(Buffer.byteLength(html) <= REPORT_LIMIT); assert.match(html, /data:image\/jpeg/);
  assert.equal(Object.keys(await prepareImages(screens, ['screens/' + '0'.repeat(16) + '.png'], {maxBytes: REPORT_LIMIT})).length, 1);
});
test('relatório: 400 capturas de 1 MB lançam o erro de tamanho', {skip: !browserAvailable, timeout: 300000}, async () => {
  const {screens, result} = bigScreens(400);
  await assert.rejects(renderSelfContained(result, {screensDir: screens}), {message: SIZE_ERROR});
});

test('relatório: marcadores na mesma coluna e distantes na vertical não são deslocados', {skip: !browserAvailable, timeout: 60000}, async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-audit-tall-')); const screens = path.join(root, 'screens'); fs.mkdirSync(screens);
  const screenshot = 'screens/' + 'f'.repeat(16) + '.png';
  fs.writeFileSync(path.join(root, screenshot), png(1366, 3000, () => [235, 238, 242]));
  const at = (id, y) => ({...base, id, rule: 'label', lane: 'untraced', screen: 'alta', title: 'Campo sem rótulo ' + id, box: {x: 100, y, width: 80, height: 20}, screenshot, pageHeight: 3000});
  const result = {generatedAt: '2026-10-25T12:00:00.000Z', designSystem: {name: 'Alta'}, findings: [at('F-1', 100), at('F-2', 1500), at('F-3', 2800), at('F-4', 105)], groups: [], designSystemReview: [], warnings: [], limitations: [],
    coverage: [{kind: 'screen', module: 'M', title: 'Tela alta', screen: 'alta', state: 'inicial', profile: 'gestor', viewport: '1366x768', status: 'evaluated', screenshot, pageHeight: 3000}]};
  const file = path.join(root, 'report.html'); fs.writeFileSync(file, await renderSelfContained(result, {screensDir: screens}));
  const browser = await launch();
  try {
    const page = await browser.newPage({viewport: {width: 1440, height: 900}});
    await page.goto(pathToFileURL(file).href);
    const lefts = await page.locator('.marker').evaluateAll(ms => Object.fromEntries(ms.map(m => [m.dataset.id, m.style.left])));
    for (const id of ['F-1', 'F-2', 'F-3']) assert(!lefts[id].includes('calc'), id + ' ' + lefts[id]);
    assert.match(lefts['F-4'], /calc/);
  } finally {await browser.close();}
});
