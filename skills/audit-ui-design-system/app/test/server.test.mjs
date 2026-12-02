import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {startServer} from '../server.mjs';
import {chromium} from 'playwright';
import {createRun, readRun, updateEstado} from '../runs.mjs';
import {tmp, skillDir, pedidoBase} from './fixtures.mjs';

const pedidoOk = {...pedidoBase, urlBase: 'http://hml.exemplo.com.br'};
async function subir(pipeline) {
  const outRoot = tmp('app-srv-'); const s = await startServer({outRoot, skillDir, pipeline});
  const api = (p, init = {}) => fetch(s.url + p, {...init, headers: {'content-type': 'application/json', ...init.headers}, body: init.body === undefined ? undefined : JSON.stringify(init.body)});
  return {...s, outRoot, api};
}
const criar = async srv => (await (await srv.api('/api/execucoes', {method: 'POST', body: pedidoOk})).json()).id;
const espera = ms => new Promise(r => setTimeout(r, ms));
function lerSSE(url) {
  return new Promise((resolve, reject) => {
    const eventos = [];
    http.get(url, res => { res.setEncoding('utf8'); let buf = '';
      res.on('data', c => { buf += c; const partes = buf.split('\n\n'); buf = partes.pop(); for (const p of partes) if (p.startsWith('data: ')) eventos.push(JSON.parse(p.slice(6))); });
      res.on('end', () => resolve(eventos)); }).on('error', reject);
  });
}

test('server: POST /api/execucoes cria com 201 e recusa pedido sem nome com 400', async () => {
  const srv = await subir(async () => {});
  try {
    const ok = await srv.api('/api/execucoes', {method: 'POST', body: pedidoOk}); assert.equal(ok.status, 201); assert.match((await ok.json()).id, /^p\d{14}[a-z]{4}$/);
    const ruim = await srv.api('/api/execucoes', {method: 'POST', body: {...pedidoOk, nome: ''}});
    assert.equal(ruim.status, 400); assert.ok((await ruim.json()).errors.some(e => e.includes('nome')));
  } finally { await srv.close(); }
});
test('server: segunda execução simultânea recebe 409 e o pipeline roda uma vez', async () => {
  let chamadas = 0; let soltar; const preso = new Promise(r => { soltar = r; });
  const srv = await subir(async () => { chamadas++; await preso; });
  try {
    const a = await criar(srv); const b = await criar(srv);
    const r1 = await srv.api(`/api/execucoes/${a}/executar`, {method: 'POST'}); assert.equal(r1.status, 202);
    const r2 = await srv.api(`/api/execucoes/${b}/executar`, {method: 'POST'}); assert.equal(r2.status, 409);
    const r3 = await srv.api(`/api/execucoes/${a}/executar`, {method: 'POST'}); assert.equal(r3.status, 409);
    assert.equal(chamadas, 1);
  } finally { soltar(); await srv.close(); }
});
test('server: executar id inexistente devolve 404', async () => {
  const srv = await subir(async () => {});
  try { assert.equal((await srv.api('/api/execucoes/pnaoexiste/executar', {method: 'POST'})).status, 404); } finally { await srv.close(); }
});
test('server: eventos SSE chegam na ordem e o fluxo fecha no evento fim; quem reconecta recebe o histórico', async () => {
  const srv = await subir(async ({emit}) => { emit({tipo: 'etapa', etapa: 'ambiente', status: 'iniciada'}); await espera(50); emit({tipo: 'log', linha: 'oi'}); emit({tipo: 'fim', status: 'concluida'}); });
  try {
    const id = await criar(srv);
    const ao_vivo = lerSSE(`${srv.url}/api/execucoes/${id}/eventos`);
    await srv.api(`/api/execucoes/${id}/executar`, {method: 'POST'});
    assert.deepEqual((await ao_vivo).map(e => e.tipo), ['etapa', 'log', 'fim']);
    assert.deepEqual((await lerSSE(`${srv.url}/api/execucoes/${id}/eventos`)).map(e => e.tipo), ['etapa', 'log', 'fim']);
  } finally { await srv.close(); }
});
test('server: Host diferente de localhost ou 127.0.0.1 recebe 403', async () => {
  const srv = await subir(async () => {});
  try {
    const status = await new Promise(resolve => http.get(`${srv.url}/api/execucoes`, {headers: {Host: 'evil.example'}}, res => { res.resume(); resolve(res.statusCode); }));
    assert.equal(status, 403);
  } finally { await srv.close(); }
});
test('server: cancelar aborta o sinal da esteira e o estado vira cancelada', async () => {
  let sinal;
  const srv = await subir(({signal}) => new Promise(resolve => { sinal = signal; signal.addEventListener('abort', resolve, {once: true}); }));
  try {
    const id = await criar(srv); await srv.api(`/api/execucoes/${id}/executar`, {method: 'POST'}); await espera(50);
    const r = await srv.api(`/api/execucoes/${id}/cancelar`, {method: 'POST'}); assert.equal(r.status, 202);
    await espera(100); assert.equal(sinal.aborted, true); assert.equal(readRun(srv.outRoot, id).estado.status, 'cancelada');
    assert.equal((await srv.api(`/api/execucoes/${id}/cancelar`, {method: 'POST'})).status, 409);
  } finally { await srv.close(); }
});
test('server: esteira que lança exceção deixa a execução bloqueada com a mensagem', async () => {
  const srv = await subir(async () => { throw new Error('quebrou geral'); });
  try {
    const id = await criar(srv); await srv.api(`/api/execucoes/${id}/executar`, {method: 'POST'}); await espera(100);
    const e = readRun(srv.outRoot, id).estado; assert.equal(e.status, 'bloqueada'); assert.match(e.bloqueios[0], /quebrou geral/);
  } finally { await srv.close(); }
});
test('server: duplicar devolve id novo e listar mostra as duas', async () => {
  const srv = await subir(async () => {});
  try {
    const id = await criar(srv); const d = await srv.api(`/api/execucoes/${id}/duplicar`, {method: 'POST'});
    assert.equal(d.status, 201); const novo = (await d.json()).id; assert.notEqual(novo, id);
    assert.equal((await (await srv.api('/api/execucoes')).json()).length, 2);
  } finally { await srv.close(); }
});
test('server: serve a tela em / e recusa rota desconhecida com 404', async () => {
  const srv = await subir(async () => {});
  try {
    const r = await fetch(srv.url + '/'); assert.equal(r.status, 200); assert.match(await r.text(), /<html lang="pt-BR"/);
    assert.equal((await fetch(srv.url + '/nao-existe')).status, 404);
    assert.equal((await fetch(srv.url + '/../package.json')).status, 404);
  } finally { await srv.close(); }
});
test('server: ao subir, execução que ficou em-execucao vira bloqueada por interrupção', async () => {
  const outRoot = tmp('app-srv-'); const {id} = createRun(outRoot, pedidoOk); updateEstado(outRoot, id, {status: 'em-execucao'});
  const s = await startServer({outRoot, skillDir, pipeline: async () => {}});
  try { const e = readRun(outRoot, id).estado; assert.equal(e.status, 'bloqueada'); assert.match(e.bloqueios[0], /interromp/i); } finally { await s.close(); }
});
test('server: pasta de saída não gravável rejeita citando o caminho', {skip: process.getuid?.() === 0}, async () => {
  const root = tmp('app-ro-'); fs.chmodSync(root, 0o500);
  try { await assert.rejects(startServer({outRoot: path.join(root, 'saida'), skillDir, pipeline: async () => {}}), err => err.message.includes(root)); }
  finally { fs.chmodSync(root, 0o700); }
});
test('server: GET /api/config informa a pasta de saída', async () => {
  const srv = await subir(async () => {});
  try { assert.equal((await (await srv.api('/api/config')).json()).outRoot, srv.outRoot); } finally { await srv.close(); }
});

test('server: POST de outra origem recebe 403 e não cria execução (CSRF)', async () => {
  const srv = await subir(async () => {});
  try {
    const r = await fetch(srv.url + '/api/execucoes', {method: 'POST', headers: {'content-type': 'application/json', origin: 'https://evil.example'}, body: JSON.stringify(pedidoOk)});
    assert.equal(r.status, 403); assert.equal((await (await srv.api('/api/execucoes')).json()).length, 0);
    const ok = await fetch(srv.url + '/api/execucoes', {method: 'POST', headers: {'content-type': 'application/json', origin: srv.url}, body: JSON.stringify(pedidoOk)});
    assert.equal(ok.status, 201);
  } finally { await srv.close(); }
});
test('server: POST sem content-type application/json recebe 415 (formulário cruzado não passa por preflight)', async () => {
  const srv = await subir(async () => {});
  try {
    const r = await fetch(srv.url + '/api/execucoes', {method: 'POST', headers: {'content-type': 'text/plain'}, body: JSON.stringify(pedidoOk)});
    assert.equal(r.status, 415); assert.equal((await (await srv.api('/api/execucoes')).json()).length, 0);
  } finally { await srv.close(); }
});

test('server: ao subir, regera o portal da pasta (abas) e remove o como-funciona.html de versão antiga', async () => {
  const outRoot = tmp('app-srv-'); fs.writeFileSync(path.join(outRoot, 'index.html'), '<html>portal antigo</html>'); fs.writeFileSync(path.join(outRoot, 'como-funciona.html'), '<html>antigo</html>');
  const s = await startServer({outRoot, skillDir, pipeline: async () => {}});
  try {
    const html = fs.readFileSync(path.join(outRoot, 'index.html'), 'utf8');
    assert.match(html, /role="tab"[^>]*>Metodologia</); assert.match(html, /As 10 heurísticas/); assert.doesNotMatch(html, /portal antigo/);
    assert.ok(!fs.existsSync(path.join(outRoot, 'como-funciona.html')));
  } finally { await s.close(); }
});

test('server: a tela inicial tem as abas Avaliação e Metodologia, com o racional das heurísticas e o formulário', async () => {
  const srv = await subir(async () => {});
  try {
    const html = await (await fetch(srv.url + '/')).text();
    assert.match(html, /role="tablist"/); assert.match(html, /role="tab"[^>]*>Avaliação</); assert.match(html, /role="tab"[^>]*>Metodologia</);
    for (const t of ['As 10 heurísticas', 'Escala de severidade', 'As quatro filas de esforço', 'O que a ferramenta não faz', 'aplicativo local', 'id="form"']) assert.ok(html.includes(t), t);
    assert.ok(!html.includes('<!--METODOLOGIA-->'));
  } finally { await srv.close(); }
});
const navegador = fs.existsSync(process.env.AUDIT_BROWSER_EXECUTABLE ?? chromium.executablePath());
test('server: no navegador, a aba Metodologia alterna com o formulário, responde ao teclado e abre por link direto', {skip: !navegador, timeout: 60000}, async () => {
  const srv = await subir(async () => {}); const b = await chromium.launch(); const erros = [];
  try {
    const p = await b.newPage(); p.on('pageerror', e => erros.push(String(e)));
    await p.goto(srv.url + '/'); await p.waitForLoadState('load');
    assert.equal(await p.locator('#form').isVisible(), true); assert.equal(await p.locator('#metodologia').isVisible(), false);
    await p.getByRole('tab', {name: 'Metodologia'}).click();
    assert.equal(await p.locator('#metodologia').isVisible(), true); assert.equal(await p.locator('#form').isVisible(), false);
    assert.equal(await p.locator('#d-heuristicas ~ .table-wrap tbody tr').first().isVisible(), true);
    await p.getByRole('tab', {name: 'Metodologia'}).focus(); await p.keyboard.press('ArrowLeft');
    assert.equal(await p.locator('#form').isVisible(), true);
    await p.goto(srv.url + '/#d-severidade'); await p.reload();
    assert.equal(await p.locator('#d-severidade').isVisible(), true); assert.equal(await p.locator('#form').isVisible(), false);
    assert.deepEqual(erros, []);
  } finally { await b.close(); await srv.close(); }
});

test('server: login-concluido grava o sinal do perfil, recusa perfil fora do pedido e execução parada', async () => {
  let soltar; const preso = new Promise(r => { soltar = r; }); let runDir;
  const srv = await subir(async ({outRoot, id}) => { runDir = path.join(outRoot, id); await preso; });
  try {
    const id = (await (await srv.api('/api/execucoes', {method: 'POST', body: {...pedidoOk, perfis: ['gestor']}})).json()).id;
    assert.equal((await srv.api(`/api/execucoes/${id}/login-concluido`, {method: 'POST', body: {perfil: 'gestor'}})).status, 409);
    await srv.api(`/api/execucoes/${id}/executar`, {method: 'POST'}); await espera(50);
    assert.equal((await srv.api(`/api/execucoes/${id}/login-concluido`, {method: 'POST', body: {perfil: '../x'}})).status, 400);
    assert.equal((await srv.api(`/api/execucoes/${id}/login-concluido`, {method: 'POST', body: {perfil: 'gestor'}})).status, 202);
    assert.ok(fs.existsSync(path.join(runDir, 'login-gestor.pronto')));
  } finally { soltar(); await srv.close(); }
});
test('server: no navegador, o aviso de login mostra o perfil e o botão Concluí o login grava o sinal', {skip: !navegador, timeout: 60000}, async () => {
  let runDir; let soltar; const preso = new Promise(r => { soltar = r; });
  const srv = await subir(async ({outRoot, id, emit}) => { runDir = path.join(outRoot, id); emit({tipo: 'etapa', etapa: 'login', status: 'iniciada'}); emit({tipo: 'aguardando-login', perfil: 'gestor', url: 'http://x/entrar'}); await preso; });
  const b = await chromium.launch();
  try {
    const p = await b.newPage(); await p.goto(srv.url + '/');
    await p.fill('#nome', 'Teste login'); await p.fill('#urlBase', 'http://hml.exemplo.com.br'); await p.fill('#perfis', 'gestor'); await p.click('#executar');
    await p.waitForSelector('#aviso-login:not([hidden])'); assert.match(await p.textContent('#aviso-login'), /gestor/);
    await p.getByRole('button', {name: 'Concluí o login'}).click(); await p.waitForFunction(() => document.getElementById('aviso-login').hidden);
    assert.ok(fs.existsSync(path.join(runDir, 'login-gestor.pronto')));
  } finally { soltar(); await b.close(); await srv.close(); }
});

test('server: a tela tem os parâmetros da exploração e envia profundidade e máximo de telas no pedido', {skip: !navegador, timeout: 60000}, async () => {
  const srv = await subir(async () => {}); const b = await chromium.launch();
  try {
    const p = await b.newPage(); await p.goto(srv.url + '/');
    assert.equal(await p.locator('#profundidade').inputValue(), '3'); assert.equal(await p.locator('#maxTelas').inputValue(), '25'); assert.equal(await p.locator('#profundidade').isDisabled(), true);
    await p.check('#explorar'); assert.equal(await p.locator('#profundidade').isDisabled(), false);
    await p.fill('#nome', 'Explorar'); await p.fill('#urlBase', 'http://hml.exemplo.com.br'); await p.fill('#profundidade', '4'); await p.fill('#maxTelas', '40'); await p.click('#executar');
    await p.waitForFunction(async () => (await (await fetch('/api/execucoes')).json()).length > 0);
    const [{id}] = await (await srv.api('/api/execucoes')).json(); const {pedido} = await (await srv.api(`/api/execucoes/${id}`)).json();
    assert.deepEqual([pedido.explorar, pedido.profundidade, pedido.maxTelas], [true, 4, 40]);
  } finally { await b.close(); await srv.close(); }
});
