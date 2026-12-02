import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {renderIndex, writePortal} from '../portal.mjs';
import {chromium} from 'playwright';
import {createRun, updateEstado} from '../runs.mjs';
import {tmp, pedidoBase} from './fixtures.mjs';

const runs = [
  {id: 'p20261020100000aaaa', nome: 'Antiga bloqueada', cliente: 'Cliente Exemplo', status: 'bloqueada', criadoEm: '2026-10-20T10:00:00.000Z', bloqueios: ['Chromium não encontrado']},
  {id: 'p20261028100000bbbb', nome: 'Nova concluída', cliente: 'Cliente Exemplo', status: 'concluida', criadoEm: '2026-10-28T10:00:00.000Z', bloqueios: [], relatorio: '/x/p20261028100000bbbb/index.html'},
  {id: 'p20261025100000cccc', nome: 'Meio cancelada', cliente: '', status: 'cancelada', criadoEm: '2026-10-25T10:00:00.000Z', bloqueios: []}
];

test('portal: renderIndex lista as três, da mais recente à mais antiga, com link só para a concluída', () => {
  const html = renderIndex([...runs].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)));
  const pos = n => html.indexOf(n);
  assert.ok(pos('Nova concluída') < pos('Meio cancelada') && pos('Meio cancelada') < pos('Antiga bloqueada'));
  assert.ok(html.includes('href="./p20261028100000bbbb/index.html"'));
  assert.equal((html.match(/href="\.\/p\d/g) ?? []).length, 1);
  assert.ok(html.includes('Chromium não encontrado'));
});
test('portal: renderIndex é autocontido, sem http, script externo ou folha de estilo externa', () => {
  const html = renderIndex(runs);
  // Links de referência (<a href>) são conteúdo; o que não pode existir é carga de recurso externo ao abrir.
  assert.doesNotMatch(html, /<script[^>]+src=/i); assert.doesNotMatch(html, /<link[^>]+href=/i); assert.doesNotMatch(html, /<(img|iframe|source|video|audio)[^>]+src=["']?https?:/i);
  assert.doesNotMatch(html, /url\(\s*["']?https?:/i); assert.doesNotMatch(html, /@import/i);
  assert.match(html, /<meta charset="utf-8">/i); assert.match(html, /<html lang="pt-BR"/);
});
test('portal: renderIndex vazio mostra "Nenhuma avaliação executada"', () => {
  assert.match(renderIndex([]), /Nenhuma avaliação executada/);
});
test('portal: nome com <script> é escapado', () => {
  const html = renderIndex([{...runs[0], nome: '<script>alert(1)</script>'}]);
  assert.ok(!html.includes('<script>alert(1)</script>')); assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
});
test('portal: datas visíveis em DD/MM/AAAA', () => {
  const html = renderIndex(runs);
  assert.match(html, /28\/10\/2026/); assert.doesNotMatch(html, /2026-10-28/);
});
test('portal: o index tem as abas Avaliações e Metodologia, com a metodologia completa no painel', () => {
  const html = renderIndex(runs);
  assert.match(html, /role="tablist"/); assert.equal((html.match(/role="tab"/g) ?? []).length, 2);
  assert.match(html, /role="tab"[^>]*>Avaliações</); assert.match(html, /role="tab"[^>]*>Metodologia</);
  assert.match(html, /id="metodologia"[^>]*role="tabpanel"|role="tabpanel"[^>]*id="metodologia"/);
  for (const trecho of ['As 10 heurísticas', 'Escala de severidade', 'As quatro filas de esforço', 'O que a ferramenta não faz', 'aplicativo local']) assert.ok(html.includes(trecho), trecho);
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+rel=["']?stylesheet|mermaid/i);
  assert.doesNotMatch(html, /banco do portal|sessão do Claude Code aberta/);
});
test('portal: a aba Metodologia existe também sem nenhuma avaliação', () => {
  const html = renderIndex([]); assert.match(html, /Nenhuma avaliação executada/); assert.match(html, /As 10 heurísticas/);
});
test('portal: writePortal grava só o index.html, com a lista e a metodologia', () => {
  const root = tmp('app-portal-'); const a = createRun(root, {...pedidoBase, nome: 'Piloto'});
  updateEstado(root, a.id, {status: 'concluida'}); fs.writeFileSync(path.join(root, a.id, 'index.html'), '<html></html>');
  const r = writePortal(root);
  assert.ok(fs.existsSync(r.index)); assert.ok(!fs.existsSync(path.join(root, 'como-funciona.html')));
  const lista = fs.readFileSync(r.index, 'utf8'); assert.ok(lista.includes(`href="./${a.id}/index.html"`)); assert.ok(lista.includes('As 10 heurísticas'));
});
const navegador = fs.existsSync(process.env.AUDIT_BROWSER_EXECUTABLE ?? chromium.executablePath());
test('portal: no navegador, as abas alternam os painéis, respondem ao teclado e abrem por link direto', {skip: !navegador, timeout: 60000}, async () => {
  const root = tmp('app-portal-'); const a = createRun(root, {...pedidoBase, nome: 'Piloto'}); updateEstado(root, a.id, {status: 'bloqueada'}); const {index} = writePortal(root);
  const b = await chromium.launch(); const erros = [];
  try {
    const p = await b.newPage(); p.on('pageerror', e => erros.push(String(e)));
    await p.goto('file://' + index);
    assert.equal(await p.locator('#avaliacoes').isVisible(), true); assert.equal(await p.locator('#metodologia').isVisible(), false);
    await p.getByRole('tab', {name: 'Metodologia'}).click();
    assert.equal(await p.locator('#metodologia').isVisible(), true); assert.equal(await p.locator('#avaliacoes').isVisible(), false);
    assert.equal(await p.getByRole('tab', {name: 'Metodologia'}).getAttribute('aria-selected'), 'true');
    await p.getByRole('tab', {name: 'Metodologia'}).focus(); await p.keyboard.press('ArrowLeft');
    assert.equal(await p.locator('#avaliacoes').isVisible(), true);
    await p.goto('file://' + index + '#d-severidade'); await p.reload();
    assert.equal(await p.locator('#metodologia').isVisible(), true); assert.equal(await p.locator('#d-severidade').isVisible(), true);
    await p.goto('file://' + index + '#metodologia'); await p.reload(); assert.equal(await p.locator('#metodologia').isVisible(), true);
    assert.deepEqual(erros, []);
  } finally { await b.close(); }
});
