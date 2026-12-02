import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {chromium} from 'playwright';
import axe from 'axe-core';
import {audit} from '../audit.mjs';
import {recordSession} from '../login.mjs';

const browserAvailable = fs.existsSync(process.env.AUDIT_BROWSER_EXECUTABLE ?? chromium.executablePath());
test('browser: mensagens, contratos do DS, props no código, cobertura com falha e interações do relatório', {skip: !browserAvailable, timeout: 60000}, async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-audit-browser-'));
  const ref = {source: 'native', pointer: 'Button'};
  const ds = {schemaVersion: '1.0', name: 'Fixture native DS', sources: [{id: 'native', location: 'fixture/Button', revision: '1'}], catalogComplete: true,
    identityAttribute: 'data-ds-component', components: [{id: 'Button', name: 'Button', reference: ref,
      imports: [{module: '@fixture/ui', export: 'Button'}], selector: '[data-ds-component="Button"]',
      props: {variant: {allowed: ['primary'], reference: ref}}, contracts: [
        {id: 'variant', type: 'attribute', property: 'data-variant', expected: ['primary'], reference: ref},
        {id: 'module', type: 'attribute', property: 'data-module', expected: 'govuk-button', match: 'includesToken', reference: ref},
        {id: 'color', type: 'style', property: 'color', expected: 'rgb(0, 0, 0)', reference: ref}
      ]}]};
  const bad = '<!doctype html><html lang="pt-BR"><head><title>Avaliação</title></head><body><main><h1>Avaliação</h1><button data-ds-component="Button" data-variant="unapproved" style="color:rgb(240,240,240);background:white"></button><input id="unlabelled"><button data-ds-component="Button" data-variant="unapproved" data-module="govuk-button">B2</button><button data-ds-component="Button" data-variant="unapproved" data-module="govuk-button">B3</button><div data-ds-component="Local">Componente local</div><div role="alert" class="toast" style="position:fixed;top:0;right:0">Erro 500: NullPointerException</div><div><label for="peso">Peso</label><input id="peso" aria-invalid="true"></div><div class="field"><label for="data">Data</label><input id="data" aria-invalid="true"><span class="error-message">Informe a data no formato DD/MM/AAAA.</span></div></main></body></html>';
  const clean = '<!doctype html><html lang="pt-BR"><head><title>Avaliação</title></head><body><main><h1>Avaliação</h1><label for="name">Nome</label><input id="name"><button data-ds-component="Button" data-variant="primary" data-module="govuk-button url-params" style="color:black;background:white">Salvar</button></main></body></html>';
  const server = http.createServer((req, res) => {
    if (req.url === '/bad') {res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(bad);}
    else if (req.url === '/clean') {res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(clean);}
    else if (req.url === '/report') {res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(fs.readFileSync(path.join(root, 'out/report.html')));}
    else if (/^\/screens\/[a-f0-9]{16}\.png$/.test(req.url)) {res.setHeader('Content-Type', 'image/png'); res.end(fs.readFileSync(path.join(root, 'out', req.url.slice(1))));}
    else {res.writeHead(404); res.end('missing');}
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  try {
    fs.mkdirSync(path.join(root, 'source'));
    fs.writeFileSync(path.join(root, 'source/App.tsx'), "import {Button} from '@fixture/ui';export const App=()=> <Button variant='unapproved'/>;");
    fs.writeFileSync(path.join(root, 'ds.json'), JSON.stringify(ds));
    fs.writeFileSync(path.join(root, 'targets.json'), JSON.stringify({timeoutMs: 1500, viewports: [{width: 1280, height: 800}], screens: [
      {id: 'bad', url: url + '/bad', readySelector: 'main', kind: 'design-system'},
      {id: 'clean', url: url + '/clean', readySelector: 'main', steps: [{action: 'expectVisible', selector: 'text=Salvar'}]},
      {id: 'focus', url: url + '/clean', readySelector: 'main', steps: [{action: 'expectFocused', selector: '#nao-existe'}]},
      {id: 'focus-confirmed', url: url + '/clean', readySelector: 'main', steps: [{action: 'expectFocused', selector: '#nao-existe', confirmed: true}]},
      {id: 'unreachable', url: url + '/missing'}
    ]}));
    const result = await audit({'design-system': path.join(root, 'ds.json'), targets: path.join(root, 'targets.json'), source: path.join(root, 'source'), output: path.join(root, 'out')});
    for (const rule of ['message-technical-code', 'message-error-in-toast']) assert(result.findings.some(f => f.rule === rule && f.screen === 'bad' && f.status === 'needs-review' && f.category === 'message'), rule);
    const orphan = result.findings.filter(f => f.rule === 'message-field-without-text' && f.screen === 'bad');
    assert.deepEqual(orphan.map(f => f.selector), ['#peso']);
    assert.ok(result.findings.every(f => f.category !== 'accessibility'));
    const badRow = result.coverage.find(c => c.screen === 'bad');
    assert(badRow.snapshot && JSON.parse(fs.readFileSync(path.join(root, 'out', badRow.snapshot), 'utf8')).elements.some(e => e.role === 'button' && e.dsComponent === 'Button'));
    assert.equal(badRow.messages.total, 2); assert.deepEqual(badRow.messages.byKind, {error: 2}); assert.equal(badRow.messages.invalidFieldsWithoutMessage, 1);
    const inline = badRow.messageList.items.find(m => m.field);
    assert.equal(inline.presentation, 'inline'); assert.equal(inline.field.selector, '#data'); assert.equal(inline.field.invalidMarked, true);
    assert.equal(badRow.messageList.items.find(m => m.role === 'alert').presentation, 'toast');
    assert(result.findings.some(f => f.rule === 'ds-style:Button:color'));
    assert(result.findings.some(f => f.rule === 'ds-attribute:Button:variant'));
    assert(result.findings.some(f => f.rule === 'ds-source-prop:Button:variant'));
    assert(result.findings.some(f => f.rule === 'ds-unknown-component' && f.component === 'Local' && f.status === 'needs-review'));
    assert.equal(result.findings.filter(f => f.screen === 'clean' && f.status === 'confirmed').length, 0);
    assert.equal(result.findings.filter(f => f.rule === 'ds-attribute:Button:variant' && f.screen === 'bad').length, 3);
    const boxes = result.findings.filter(f => f.rule === 'ds-attribute:Button:variant').map(f => JSON.stringify(f.box));
    assert.equal(new Set(boxes).size, 3);
    assert.equal(result.findings.filter(f => f.rule === 'ds-attribute:Button:module' && f.screen === 'clean').length, 0);
    assert.equal(result.findings.filter(f => f.screen === 'clean' && f.rule.startsWith('behavior-')).length, 0);
    const soft = result.findings.find(f => f.rule === 'behavior-expectFocused' && f.screen === 'focus');
    assert.equal(soft.status, 'needs-review'); assert.equal(soft.severity, 'moderate');
    assert.equal(result.findings.find(f => f.rule === 'behavior-expectFocused' && f.screen === 'focus-confirmed').status, 'confirmed');
    assert.equal(result.coverage.find(c => c.screen === 'unreachable').status, 'failed');
    assert(result.designSystemReview.some(r => r.type === 'component-defect'));
    const browser = await chromium.launch({headless: true, ...(process.env.AUDIT_BROWSER_EXECUTABLE ? {executablePath: process.env.AUDIT_BROWSER_EXECUTABLE} : {}),
      args: process.env.AUDIT_BROWSER_ARGS ? JSON.parse(process.env.AUDIT_BROWSER_ARGS) : []});
    try {
      const page = await browser.newPage(); const errors = []; page.on('pageerror', error => errors.push(error.message));
      await page.goto(url + '/report');
      assert.equal(await page.locator('[data-module]').count(), 1);
      await page.getByRole('navigation', {name: 'Módulos e telas'}).getByRole('button', {name: /^bad/}).click();
      assert(await page.locator('#shot').evaluate(img => img.complete && img.naturalWidth > 0));
      const markers = await page.locator('.marker').count(); assert(markers > 0);
      await page.locator('#f-status').selectOption('needs-review');
      assert.equal(await page.locator('#finding-list button').count(), result.findings.filter(f => f.screen === 'bad' && f.status === 'needs-review').length);
      await page.locator('#f-status').selectOption('');
      await page.locator('.marker').first().click();
      assert.match(await page.locator('#panel').textContent(), /Arquivo e linha/);
      await page.addScriptTag({content: axe.source});
      const reportChecks = await page.evaluate(() => window.axe.run(document, {runOnly: {type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']}}));
      assert.equal(reportChecks.violations.length, 0, JSON.stringify(reportChecks.violations.map(v => [v.id, v.nodes.map(n => n.target)])));
      await page.screenshot({path: path.join(root, 'report-preview.png'), fullPage: true});
      assert.deepEqual(errors, []);
      console.log(JSON.stringify({preview: path.join(root, 'report-preview.png'), audit: path.join(root, 'out/audit.json'), rules: [...new Set(result.findings.map(f => f.rule))]}));
    } finally {await browser.close();}
  } finally {await new Promise(resolve => server.close(resolve));}
});

test('browser: perfis, sessão expirada e achado com perfil', {skip: !browserAvailable, timeout: 60000}, async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-audit-profiles-'));
  const ref = {source: 'native', pointer: 'Button'};
  const ds = {schemaVersion: '1.0', name: 'Fixture', sources: [{id: 'native', location: 'fixture', revision: '1'}], catalogComplete: true, components: []};
  const page = body => '<!doctype html><html lang="pt-BR"><head><title>Avaliação</title></head><body><main><h1>Área</h1>' + body + '</main></body></html>';
  const server = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (req.url === '/privado') {
      if (!/(^|;\s*)sessao=1/.test(req.headers.cookie ?? '')) {res.writeHead(302, {Location: '/login'}); res.end(); return;}
      res.end(page('<p class="empty-state">Nenhum registro encontrado</p>'));
    } else if (req.url === '/login') res.end(page('<label for="u">Usuário</label><input id="u">'));
    else {res.writeHead(404); res.end('missing');}
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  try {
    fs.writeFileSync(path.join(root, 'ds.json'), JSON.stringify(ds));
    fs.writeFileSync(path.join(root, 'gestor.json'), JSON.stringify({cookies: [{name: 'sessao', value: '1', domain: '127.0.0.1', path: '/', expires: -1, httpOnly: false, secure: false, sameSite: 'Lax'}], origins: []}));
    fs.writeFileSync(path.join(root, 'targets.json'), JSON.stringify({timeoutMs: 1500, loginURLPattern: '/login', viewports: [{width: 1280, height: 800}],
      profiles: [{id: 'gestor', storageState: 'gestor.json'}], screens: [
        {id: 'privado-anonimo', url: url + '/privado', readySelector: 'main'},
        {id: 'privado-gestor', url: url + '/privado', readySelector: 'main', profiles: ['gestor']}]}));
    const result = await audit({'design-system': path.join(root, 'ds.json'), targets: path.join(root, 'targets.json'), output: path.join(root, 'out')});
    const anon = result.coverage.find(c => c.screen === 'privado-anonimo');
    assert.equal(anon.status, 'failed'); assert.equal(anon.profile, 'anonimo');
    assert.equal(anon.error, 'Sessão expirada ou login necessário para o perfil anonimo');
    assert.equal(result.findings.filter(f => f.screen === 'privado-anonimo').length, 0);
    const gestor = result.coverage.find(c => c.screen === 'privado-gestor');
    assert.equal(gestor.status, 'evaluated'); assert.equal(gestor.profile, 'gestor');
    const empty = result.findings.find(f => f.rule === 'message-empty-without-path' && f.screen === 'privado-gestor');
    assert.equal(empty.profile, 'gestor');
  } finally {await new Promise(resolve => server.close(resolve));}
});

test('browser: login com steps roda sem janela, usa valueFromEnv e grava o storageState', {skip: !browserAvailable, timeout: 60000}, async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-audit-login-steps-'));
  const server = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (req.url === '/login') res.end('<!doctype html><title>Login</title><input id="senha" type="password"><button id="entrar" onclick="if(document.getElementById(\'senha\').value===\'segredo\'){document.cookie=\'sessao=1; path=/\';location.href=\'/inicio\'}">Entrar</button>');
    else res.end('<!doctype html><title>Início</title><h1>Início</h1>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  process.env.AUDIT_TEST_SENHA = 'segredo';
  try {
    const out = path.join(root, 'sessao.json');
    const profile = {id: 'gestor', login: {url: url + '/login', successURL: '/inicio$', steps: [{action: 'fill', selector: '#senha', valueFromEnv: 'AUDIT_TEST_SENHA'}, {action: 'click', selector: '#entrar'}]}};
    await recordSession({profile, out, config: {timeoutMs: 3000}});
    const state = JSON.parse(fs.readFileSync(out, 'utf8'));
    assert(state.cookies.some(c => c.name === 'sessao' && c.value === '1'));
  } finally {delete process.env.AUDIT_TEST_SENHA; await new Promise(resolve => server.close(resolve));}
});

test('browser: jornada contínua com captura por passo, falha parcial e módulos', {skip: !browserAvailable, timeout: 60000}, async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-audit-journey-'));
  const ds = {schemaVersion: '1.0', name: 'Fixture', sources: [{id: 'native', location: 'fixture', revision: '1'}], catalogComplete: true, components: []};
  const form = '<!doctype html><html lang="pt-BR"><head><title>Cadastro</title></head><body><main><h1>Cadastro</h1><div id="etapa1"><label for="nome">Nome</label><input id="nome"><button id="avancar" onclick="document.getElementById(\'resumo\').textContent=document.getElementById(\'nome\').value;document.getElementById(\'resumo\').setAttribute(\'data-nome\',document.getElementById(\'nome\').value);document.getElementById(\'etapa1\').hidden=true;document.getElementById(\'etapa2\').hidden=false">Avançar</button></div><div id="etapa2" hidden><p id="resumo"></p><p id="vazio" class="empty">Nenhum item adicionado</p><button id="salvar" onclick="document.getElementById(\'ok\').hidden=false">Salvar</button><p id="ok" role="status" hidden>Cadastro salvo com sucesso.</p></div></main></body></html>';
  const server = http.createServer((req, res) => {res.setHeader('Content-Type', 'text/html; charset=utf-8'); if (req.url === '/form') res.end(form); else {res.writeHead(404); res.end('missing');}});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  try {
    fs.writeFileSync(path.join(root, 'ds.json'), JSON.stringify(ds));
    fs.writeFileSync(path.join(root, 'targets.json'), JSON.stringify({timeoutMs: 1500, viewports: [{width: 1280, height: 800}],
      screens: [{id: 'tela', module: 'Cadastro', title: 'Formulário', url: url + '/form', readySelector: 'main'}],
      journeys: [
        {id: 'cadastro', module: 'Cadastro', title: 'Criar cadastro', url: url + '/form', allowWrites: true, readySelector: 'main', steps: [
          {action: 'fill', selector: '#nome', value: 'Maria'},
          {action: 'click', selector: '#avancar', capture: 'etapa-2'},
          {action: 'expectAttribute', selector: '#resumo', property: 'data-nome', value: 'Maria'},
          {action: 'click', selector: '#salvar', writes: true, capture: 'confirmacao'}]},
        {id: 'quebrada', url: url + '/form', readySelector: 'main', steps: [
          {action: 'click', selector: '#avancar', capture: 'primeiro'},
          {action: 'click', selector: '#nao-existe'},
          {action: 'click', selector: '#salvar', capture: 'nunca'}]}]}));
    const result = await audit({'design-system': path.join(root, 'ds.json'), targets: path.join(root, 'targets.json'), output: path.join(root, 'out')});
    const journey = result.coverage.find(c => c.screen === 'cadastro');
    assert.equal(journey.kind, 'journey'); assert.equal(journey.module, 'Cadastro'); assert.equal(journey.title, 'Criar cadastro'); assert.equal(journey.status, 'evaluated');
    assert.deepEqual(journey.steps.map(s => [s.capture, s.status]), [['etapa-2', 'evaluated'], ['confirmacao', 'evaluated']]);
    assert.notEqual(journey.steps[0].screenshot, journey.steps[1].screenshot);
    for (const step of journey.steps) assert(fs.existsSync(path.join(root, 'out', step.screenshot)));
    const label = result.findings.filter(f => f.rule === 'message-empty-without-path' && f.screen === 'cadastro');
    assert.deepEqual(label.map(f => f.state).sort(), ['confirmacao', 'etapa-2']);
    assert.equal(label[0].screenshot.startsWith('screens/'), true);
    // estado contínuo: o nome preenchido no passo 1 chega ao resumo da etapa 2 (expectAttribute passou, sem achado de comportamento)
    assert.equal(result.findings.filter(f => f.screen === 'cadastro' && f.category === 'behavior').length, 0);
    assert(label.every(f => f.selector === '#vazio'));
    assert.deepEqual(journey.steps[1].messageList.items.map(m => m.kind).sort(), ['empty', 'success']);
    assert.deepEqual(journey.messages.byKind, {empty: 2, success: 1});
    const screen = result.coverage.find(c => c.screen === 'tela');
    assert.equal(screen.kind, 'screen'); assert.equal(screen.module, 'Cadastro'); assert.equal(screen.title, 'Formulário');
    const broken = result.coverage.find(c => c.screen === 'quebrada');
    assert.equal(broken.status, 'failed'); assert.equal(broken.failedStep, 1); assert.match(broken.error, /Passo 2/);
    assert.deepEqual(broken.steps.map(s => [s.capture, s.status]), [['primeiro', 'evaluated']]);
    assert(result.findings.some(f => f.screen === 'quebrada' && f.state === 'primeiro'));
    assert.equal(result.findings.some(f => f.state === 'nunca'), false);
  } finally {await new Promise(resolve => server.close(resolve));}
});

test('browser: consistência entre telas, regra de presença e avisos de tokens', {skip: !browserAvailable, timeout: 60000}, async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-audit-consistency-'));
  const ref = {source: 'native', pointer: 'Tabela'};
  fs.mkdirSync(path.join(root, 'tokens'));
  fs.writeFileSync(path.join(root, 'tokens/a.css'), ':root{--color-primary:#0B5CAD}');
  fs.writeFileSync(path.join(root, 'tokens/b.css'), ':root{--quebrado:');
  const ds = {schemaVersion: '1.0', name: 'Fixture', sources: [{id: 'native', location: 'fixture', revision: '1'}], catalogComplete: true, components: [], tokenRoots: ['tokens'],
    presenceRules: [{id: 'tabela-ordenavel', role: 'table', scopeSelector: 'table', requiredSelector: 'th[aria-sort]', reference: ref}]};
  const table = sortable => `<table><thead><tr><th${sortable ? ' aria-sort="none"' : ''}>Nome</th></tr></thead><tbody><tr><td>A</td></tr></tbody></table>`;
  const page = (bg, tables) => `<!doctype html><html lang="pt-BR"><head><title>Lista</title><style>.btn-primary{color:#fff;background:${bg};border:0;height:36px}</style></head><body><main><h1>Lista</h1><button class="btn-primary mt-2">Novo</button>${tables.map(table).join('')}</main></body></html>`;
  const pages = {'/a': page('#0B5CAD', [true]), '/b': page('#0B5CAD', [true]), '/c': page('#1A73E8', [true, false])};
  const server = http.createServer((req, res) => {res.setHeader('Content-Type', 'text/html; charset=utf-8'); if (pages[req.url]) res.end(pages[req.url]); else {res.writeHead(404); res.end('missing');}});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  try {
    fs.writeFileSync(path.join(root, 'ds.json'), JSON.stringify(ds));
    fs.writeFileSync(path.join(root, 'targets.json'), JSON.stringify({timeoutMs: 1500, viewports: [{width: 1280, height: 800}], maskSelectors: ['h1'],
      screens: ['a', 'b', 'c'].map(id => ({id, module: 'Cadastros', url: url + '/' + id, readySelector: 'main'}))}));
    const result = await audit({'design-system': path.join(root, 'ds.json'), targets: path.join(root, 'targets.json'), output: path.join(root, 'out')});
    const variant = result.findings.filter(f => f.rule === 'consistency-variant:button');
    assert.equal(variant.length, 1);
    assert.equal(variant[0].screen, 'c'); assert.equal(variant[0].status, 'confirmed'); assert.equal(variant[0].heuristic, 4); assert.equal(variant[0].module, 'Cadastros');
    assert.equal(variant[0].actual['background-color'], 'rgb(26, 115, 232)'); assert.equal(variant[0].evidence.token, 'color-primary');
    assert(variant[0].screenshot.startsWith('screens/') && variant[0].box);
    const presence = result.findings.filter(f => f.rule === 'consistency-presence:tabela-ordenavel');
    assert.deepEqual(presence.map(f => f.screen), ['c']); assert.equal(presence[0].actual, '1 de 2 sem th[aria-sort]');
    assert.deepEqual(result.coverage.find(c => c.screen === 'a').presence, [{id: 'tabela-ordenavel', scope: 1, missing: 0}]);
    assert.deepEqual(result.coverage.find(c => c.screen === 'c').presence, [{id: 'tabela-ordenavel', scope: 2, missing: 1}]);
    const group = result.consistency.groups.find(g => g.key === 'button.btn-primary');
    assert.equal(group.variants.length, 2); assert.equal(group.id, variant[0].consistencyGroup);
    assert(result.groups.some(g => g.consistencyGroup === group.id && g.findings.includes(variant[0].id)));
    assert(result.warnings.some(w => w.includes('b.css')));
    const heading = JSON.parse(fs.readFileSync(path.join(root, 'out', result.coverage.find(c => c.screen === 'a').snapshot), 'utf8')).elements.find(e => e.role === 'heading');
    assert.deepEqual([heading.name, heading.text], ['', ''], 'maskSelectors chega ao retrato do DOM');
  } finally {await new Promise(resolve => server.close(resolve));}
});

test('browser: sessão que expira depois de um passo falha a tela e a jornada', {skip: !browserAvailable, timeout: 60000}, async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-audit-expira-'));
  const ds = {schemaVersion: '1.0', name: 'Fixture', sources: [{id: 'native', location: 'fixture', revision: '1'}], catalogComplete: true, components: []};
  const page = body => '<!doctype html><html lang="pt-BR"><head><title>Avaliação</title></head><body><main><h1>Área</h1>' + body + '</main></body></html>';
  const server = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (req.url === '/expira') res.end(page('<a id="sair" href="/login">Continuar</a><input id="sem-rotulo">'));
    else if (req.url === '/login') res.end(page('<label for="u">Usuário</label><input id="u">'));
    else {res.writeHead(404); res.end('missing');}
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  try {
    fs.writeFileSync(path.join(root, 'ds.json'), JSON.stringify(ds));
    fs.writeFileSync(path.join(root, 'targets.json'), JSON.stringify({timeoutMs: 1500, loginURLPattern: '/login', viewports: [{width: 1280, height: 800}],
      screens: [{id: 'tela-expira', url: url + '/expira', readySelector: 'main', states: [{id: 'depois', steps: [{action: 'click', selector: '#sair'}]}]}],
      journeys: [{id: 'jornada-expira', url: url + '/expira', readySelector: 'main', steps: [{action: 'click', selector: '#sair', capture: 'apos-clique'}]}]}));
    const result = await audit({'design-system': path.join(root, 'ds.json'), targets: path.join(root, 'targets.json'), output: path.join(root, 'out')});
    const screen = result.coverage.find(c => c.screen === 'tela-expira');
    assert.equal(screen.status, 'failed'); assert.equal(screen.error, 'Sessão expirada ou login necessário para o perfil anonimo');
    const journey = result.coverage.find(c => c.screen === 'jornada-expira');
    assert.equal(journey.status, 'failed'); assert.equal(journey.error, 'Sessão expirada ou login necessário para o perfil anonimo');
    assert.deepEqual(journey.steps.map(s => [s.capture, s.status]), [['apos-clique', 'failed']]);
    assert.equal(result.findings.filter(f => ['tela-expira', 'jornada-expira'].includes(f.screen)).length, 0);
  } finally {await new Promise(resolve => server.close(resolve));}
});
