import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright';
import {collectSnapshot} from '../snapshot.mjs';

const browserAvailable = fs.existsSync(process.env.AUDIT_BROWSER_EXECUTABLE ?? chromium.executablePath());
const launch = () => chromium.launch({headless: true,
  ...(process.env.AUDIT_BROWSER_EXECUTABLE ? {executablePath: process.env.AUDIT_BROWSER_EXECUTABLE} : {}),
  ...(process.env.AUDIT_BROWSER_ARGS ? {args: JSON.parse(process.env.AUDIT_BROWSER_ARGS)} : {})});
const html = body => 'data:text/html;charset=utf-8,' + encodeURIComponent(`<!doctype html><html lang="pt-BR"><body style="margin:0">${body}</body></html>`);

test('snapshot: papéis, estilos, nomes e seletores únicos', {skip: !browserAvailable, timeout: 30000}, async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.goto(html(`<h1>Título</h1><div style="height:600px"></div><button style="background:rgb(255,0,0)">Salvar</button><button style="background:rgb(0,0,255)">Cancelar</button><button style="display:none">Oculto</button>
      <span class="tag">Atrasada</span><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table><label for="n">Nome</label><input id="n"><button data-ds-component="Button">DS</button><input type="password" id="pw"><input type="email" id="em"><span class="tag" style="display:inline-block;width:0;height:20px">Zero</span>`));
    await page.evaluate(() => scrollTo(0, 200));
    const snap = await collectSnapshot(page, {identityAttribute: 'data-ds-component'});
    const by = role => snap.elements.filter(e => e.role === role);
    assert.equal(by('button').length, 3);
    assert.deepEqual(by('button').slice(0, 2).map(e => e.styles['background-color']), ['rgb(255, 0, 0)', 'rgb(0, 0, 255)']);
    assert.equal(by('tag')[0].text, 'Atrasada');
    assert.equal(by('table').length, 1); assert.equal(by('columnheader').length, 2);
    assert.equal(by('heading').length, 1); assert.equal(by('textbox')[0].name, 'Nome');
    assert.equal(by('button')[2].dsComponent, 'Button');
    assert(by('button')[0].box.y >= 600, 'coordenadas de página somam o deslocamento de rolagem');
    for (const e of snap.elements) assert.equal(await page.evaluate(sel => document.querySelectorAll(sel).length, e.selector), 1, e.selector);
    assert.equal(by('tag').length, 1, 'elemento com largura zero é excluído');
    assert.equal(by('button').filter(e => e.name === 'DS').length, 1);
    assert.deepEqual(snap.truncated, []);
  } finally {await browser.close();}
});

test('snapshot: valor digitado em campos nunca entra no retrato', {skip: !browserAvailable, timeout: 30000}, async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.goto(html('<input type="password" id="pw"><input type="email" id="em"><input type="submit" value="Entrar"><textarea id="ta"></textarea>'));
    await page.fill('#pw', 'segredo-123'); await page.fill('#em', 'a@b.com'); await page.fill('#ta', 'texto-livre');
    const snap = await collectSnapshot(page);
    const json = JSON.stringify(snap);
    for (const secret of ['segredo-123', 'a@b.com', 'texto-livre']) assert(!json.includes(secret), secret);
    assert(snap.elements.some(e => e.role === 'button' && e.name === 'Entrar'));
  } finally {await browser.close();}
});

test('snapshot: limite por papel registra truncamento', {skip: !browserAvailable, timeout: 30000}, async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.goto(html(Array.from({length: 400}, (_, i) => `<a href="#${i}">L${i}</a>`).join('')));
    const snap = await collectSnapshot(page, {maxPerRole: 300});
    assert.equal(snap.elements.filter(e => e.role === 'link').length, 300);
    assert(snap.truncated.some(t => t.role === 'link' && t.total === 400));
  } finally {await browser.close();}
});

test('snapshot: elementos dentro de maskSelectors ficam sem nome e sem texto', {skip: !browserAvailable, timeout: 30000}, async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.goto(html('<div class="dados-pessoais"><a href="#perfil">Maria da Silva</a><h2>CPF 123.456.789-00</h2></div><a href="#sair" aria-label="Sair">Sair</a>'));
    const snap = await collectSnapshot(page, {maskSelectors: ['.dados-pessoais']});
    const json = JSON.stringify(snap.elements); // a URL data: do teste contém o próprio HTML
    for (const secret of ['Maria da Silva', '123.456.789-00']) assert(!json.includes(secret), secret);
    assert.equal(snap.elements.filter(e => e.name === '' && e.text === '').length, 2);
    assert(snap.elements.some(e => e.role === 'link' && e.name === 'Sair'));
    const broken = await collectSnapshot(page, {maskSelectors: ['text=Maria']});
    assert(broken.elements.every(e => e.name === '' && e.text === ''), 'seletor que não é CSS esvazia todos os textos');
  } finally {await browser.close();}
});

test('snapshot: papel tag só para tag, badge ou chip como palavra inteira, nunca para label', {skip: !browserAvailable, timeout: 30000}, async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    const items = [['govuk-tag', true], ['govuk-tag--blue', true], ['chip', true], ['status_badge', true], ['hashtag', false], ['stage-info', false], ['tagline', false], ['govuk-label', false], ['tag govuk-label', false]];
    await page.goto(html(items.map(([c], i) => `<span id="s${i}" class="${c}">Item ${i}</span>`).join('') + '<label id="lb" class="tag">Rótulo</label>'));
    const snap = await collectSnapshot(page);
    const tagged = new Set(snap.elements.filter(e => e.role === 'tag').map(e => e.selector));
    for (const [i, [c, expected]] of items.entries()) assert.equal(tagged.has('#s' + i), expected, c);
    assert.ok(!tagged.has('#lb'), '<label> nunca é tag');
    assert.equal(snap.elements[0].styles.display, 'inline');
  } finally {await browser.close();}
});
