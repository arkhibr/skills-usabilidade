import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {chromium} from 'playwright';
import {explorarSite, normalizarUrl, moldeDe, mapaParaMarkdown} from '../explorar.mjs';

const navegador = fs.existsSync(process.env.AUDIT_BROWSER_EXECUTABLE ?? chromium.executablePath());
const pagina = (titulo, corpo) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${titulo}</title></head><body><nav><a href="/">Início</a> <a href="/metas">Metas</a> <a href="/relatorios">Relatórios</a>
<button aria-expanded="false" id="cad" onclick="document.getElementById('sub').hidden=false">Cadastros</button>
<ul id="sub" hidden><li><a href="/cadastros/pessoas">Pessoas</a></li><li><a href="/cadastros/empresas">Empresas</a></li></ul>
<a href="/sair">Sair</a> <a href="https://externo.example/x">Externo</a> <a href="/manual.pdf">Manual</a> <a href="mailto:a@b.c">Contato</a></nav><main><h1>${titulo}</h1>${corpo}</main></body></html>`;
const lista = Array.from({length: 12}, (_, i) => `<li><a href="/metas/${i + 1}">Meta ${i + 1}</a></li>`).join('');
const abas = `<div role="tab" id="t1" aria-selected="true" onclick="mostrar(1)">Resumo</div><div role="tab" id="t2" aria-selected="false" onclick="mostrar(2)">Detalhes</div><div id="painel">Resumo das metas</div>
<script>function mostrar(n){document.getElementById('painel').innerHTML = n === 1 ? 'Resumo das metas' : '<h2>Detalhes</h2>' + 'texto longo '.repeat(30);}</script>`;
const rotas = {
  '/': ['Início', '<p>Bem-vindo</p>'], '/metas': ['Metas', `<ul>${lista}</ul>${abas}`], '/relatorios': ['Relatórios', '<a href="/relatorios/mensal">Mensal</a>'],
  '/relatorios/mensal': ['Relatório mensal', '<a href="/relatorios/mensal/detalhe">Detalhe</a>'], '/relatorios/mensal/detalhe': ['Detalhe do mensal', '<p>fim</p>'],
  '/cadastros/pessoas': ['Pessoas', '<p>lista</p>'], '/cadastros/empresas': ['Empresas', '<p>lista</p>']
};
for (let i = 1; i <= 12; i++) rotas[`/metas/${i}`] = [`Meta ${i}`, '<p>detalhe</p>'];
async function site() {
  const visitas = [];
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0]; visitas.push(u); if (u === '/sair') { r.writeHead(200); return r.end('saiu'); }
    const p = rotas[u]; if (!p) { r.writeHead(404); return r.end('nao'); } r.writeHead(200, {'content-type': 'text/html; charset=utf-8'}); r.end(pagina(...p)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); return {srv, visitas, base: `http://127.0.0.1:${srv.address().port}`};
}
const urls = (mapa, base) => mapa.telas.map(t => t.url.replace(base, '') || '/');

test('explorar: normalizarUrl tira hash, query e barra final, e moldeDe troca ids por :id', () => {
  assert.equal(normalizarUrl('/metas/?a=1#x', 'http://h.com'), 'http://h.com/metas'); assert.equal(normalizarUrl('http://H.com/', 'http://h.com'), 'http://h.com/');
  assert.equal(moldeDe('http://h.com/metas/12'), '/metas/:id'); assert.equal(moldeDe('http://h.com/u/3f2b8c1a-1111-2222-3333-444455556666/editar'), '/u/:id/editar');
  assert.equal(moldeDe('http://h.com/a/b'), '/a/b'); assert.equal(moldeDe('http://h.com/'), '/');
});
test('explorar: profundidade 1 pega a home e os filhos diretos, inclusive os do submenu expansível', {skip: !navegador, timeout: 90000}, async () => {
  const {srv, base} = await site(); const b = await chromium.launch();
  try {
    const m = await explorarSite({context: await b.newContext(), urlInicial: base + '/', profundidade: 1, maxTelas: 50, onLog() {}});
    const u = urls(m, base); for (const esperado of ['/', '/metas', '/relatorios', '/cadastros/pessoas', '/cadastros/empresas']) assert.ok(u.includes(esperado), esperado);
    assert.ok(!u.includes('/relatorios/mensal'), 'nível 2 fora'); assert.equal(m.limitado, false);
  } finally { await b.close(); srv.close(); }
});
test('explorar: a profundidade manda e telas do mesmo molde entram uma só vez', {skip: !navegador, timeout: 90000}, async () => {
  const {srv, base} = await site(); const b = await chromium.launch();
  try {
    const m2 = await explorarSite({context: await b.newContext(), urlInicial: base + '/', profundidade: 2, maxTelas: 50, onLog() {}});
    const u2 = urls(m2, base); assert.ok(u2.includes('/relatorios/mensal')); assert.ok(!u2.includes('/relatorios/mensal/detalhe'));
    assert.equal(u2.filter(x => /^\/metas\/\d+$/.test(x)).length, 1, 'um detalhe por molde');
    assert.ok(m2.pulados.filter(p => p.motivo === 'mesmo molde').length >= 11);
    const m3 = await explorarSite({context: await b.newContext(), urlInicial: base + '/', profundidade: 3, maxTelas: 50, onLog() {}});
    assert.ok(urls(m3, base).includes('/relatorios/mensal/detalhe'));
  } finally { await b.close(); srv.close(); }
});
test('explorar: nunca visita sair, link externo, arquivo nem mailto', {skip: !navegador, timeout: 90000}, async () => {
  const {srv, base, visitas} = await site(); const b = await chromium.launch();
  try {
    const m = await explorarSite({context: await b.newContext(), urlInicial: base + '/', profundidade: 3, maxTelas: 50, onLog() {}});
    assert.ok(!visitas.includes('/sair'), 'visitou /sair'); assert.ok(!visitas.includes('/manual.pdf'));
    assert.ok(m.telas.every(t => t.url.startsWith(base))); assert.ok(m.pulados.some(p => p.motivo === 'ação de risco' && p.url.endsWith('/sair')));
    assert.ok(m.pulados.some(p => p.motivo === 'outra origem')); assert.ok(m.pulados.some(p => p.motivo === 'arquivo'));
  } finally { await b.close(); srv.close(); }
});
test('explorar: maxTelas limita, marca limitado e as telas rasas vêm primeiro', {skip: !navegador, timeout: 90000}, async () => {
  const {srv, base} = await site(); const b = await chromium.launch();
  try {
    const m = await explorarSite({context: await b.newContext(), urlInicial: base + '/', profundidade: 3, maxTelas: 3, onLog() {}});
    assert.equal(m.telas.length, 3); assert.equal(m.limitado, true); assert.ok(m.telas.every(t => t.profundidade <= 1));
  } finally { await b.close(); srv.close(); }
});
test('explorar: aba que troca o conteúdo sem mudar a URL vira estado com o caminho de cliques', {skip: !navegador, timeout: 90000}, async () => {
  const {srv, base} = await site(); const b = await chromium.launch();
  try {
    const m = await explorarSite({context: await b.newContext(), urlInicial: base + '/', profundidade: 2, maxTelas: 50, onLog() {}});
    const estado = m.telas.find(t => t.url === base + '/metas' && t.passos.length === 1);
    assert.ok(estado, 'estado da aba'); assert.equal(estado.rotulo, 'Detalhes'); assert.equal(estado.passos[0].action, 'click'); assert.match(estado.passos[0].selector, /t2/);
    assert.ok(!m.telas.some(t => t.passos.some(p => /t1/.test(p.selector))), 'aba já selecionada não vira estado');
  } finally { await b.close(); srv.close(); }
});
test('explorar: sementes extras entram como nós de nível 0 e o markdown mostra a árvore e os pulados', {skip: !navegador, timeout: 90000}, async () => {
  const {srv, base} = await site(); const b = await chromium.launch();
  try {
    const m = await explorarSite({context: await b.newContext(), urlInicial: base + '/', sementes: [base + '/cadastros/empresas'], profundidade: 1, maxTelas: 50, onLog() {}});
    assert.equal(m.telas.filter(t => t.profundidade === 0).length, 2);
    const md = mapaParaMarkdown(m); assert.match(md, /^# Mapa de navegação/); assert.match(md, /- Metas/); assert.match(md, /\n {2}- /); assert.match(md, /Pulados/); assert.match(md, /ação de risco/);
  } finally { await b.close(); srv.close(); }
});

test('explorar: seções do menu entram todas, só lista de conteúdo é amostrada, e o mesmo pulado não se repete', {skip: !navegador, timeout: 90000}, async () => {
  const secoes = Array.from({length: 12}, (_, i) => `/s${i + 1}`); const noticias = Array.from({length: 12}, (_, i) => `/noticias/materia-${i + 1}`);
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0]; r.writeHead(200, {'content-type': 'text/html; charset=utf-8'});
    const nav = `<nav>${secoes.map(h => `<a href="${h}">Seção ${h}</a>`).join(' ')} <a href="https://externo.example/a">E</a> <a href="https://externo.example/a">E de novo</a></nav>`;
    r.end(`<!doctype html><html lang="pt-BR"><head><title>${u}</title></head><body>${nav}<main><h1>${u}</h1><ul>${noticias.map(h => `<li><a href="${h}">Matéria</a></li>`).join('')}</ul></main></body></html>`); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`; const b = await chromium.launch();
  try {
    const m = await explorarSite({context: await b.newContext(), urlInicial: base + '/', profundidade: 1, maxTelas: 100, onLog() {}});
    const u = urls(m, base); for (const h of secoes) assert.ok(u.includes(h), h);
    assert.equal(u.filter(x => x.startsWith('/noticias/')).length, 3, 'amostra de 3 da lista de conteúdo');
    const chaves = m.pulados.map(p => p.motivo + '|' + p.url); assert.equal(new Set(chaves).size, chaves.length, 'pulado repetido');
  } finally { await b.close(); srv.close(); }
});
