#!/usr/bin/env node
// Exploração do site pela navegação: percorre menus, submenus e links em largura, até uma profundidade e um máximo de telas,
// agrupa telas do mesmo molde e grava o mapa com o caminho de cliques até cada tela.
// CLI: node app/explorar.mjs --url <inicial> --out <mapa.json> [--profundidade 3] [--max 25] [--storage <sessao.json>] [--semente <url>]...
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {assert} from '../scripts/core.mjs';

const ARQUIVO = /\.(pdf|zip|rar|7z|docx?|xlsx?|pptx?|csv|png|jpe?g|gif|svg|webp|mp[34]|mov|exe|dmg|apk)$/i;
const RISCO = /(^|[\/\-_?=&\s])(sair|logout|log-out|signout|sign-out|desconectar|excluir|remover|deletar|apagar|delete|remove|encerrar sess)/i;
const SEGMENTO_ID = /^(\d+|[0-9a-f]{8,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
const MAX_IRMAOS = 8; const AMOSTRA_IRMAOS = 3; const MAX_EXPANSIVEIS = 15; const MAX_SONDAS = 10;

export function normalizarUrl(href, base) {
  const u = new URL(href, base); u.hash = ''; u.search = ''; u.hostname = u.hostname.toLowerCase();
  if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, '');
  return u.href;
}
export function moldeDe(url) {
  const caminho = new URL(url).pathname; if (caminho === '/') return '/';
  return '/' + caminho.split('/').filter(Boolean).map(s => (SEGMENTO_ID.test(s) ? ':id' : s)).join('/');
}
const slug = t => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Executados dentro da página.
const COLETAR_LINKS = () => {
  const visivel = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const nav = 'nav, [role=navigation], header, aside, footer, [class*=menu], [class*=sidebar], [class*=nav]';
  return [...document.querySelectorAll('a[href]')].filter(visivel).map(a => ({href: a.href, texto: (a.innerText || a.getAttribute('aria-label') || a.title || '').trim().replace(/\s+/g, ' ').slice(0, 80), nav: !!a.closest(nav)}))
    .sort((x, y) => Number(y.nav) - Number(x.nav));
};
const MARCAR_ELEMENTOS = ({expansiveis, sondas}) => {
  const visivel = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const seletor = el => {
    if (el.id && document.querySelectorAll('#' + CSS.escape(el.id)).length === 1) return '#' + CSS.escape(el.id);
    const t = el.getAttribute('data-testid'); if (t) return `[data-testid="${t}"]`;
    const partes = []; let n = el;
    while (n && n.nodeType === 1 && n !== document.body) { let i = 1; let s = n; while ((s = s.previousElementSibling)) if (s.tagName === n.tagName) i++; partes.unshift(`${n.tagName.toLowerCase()}:nth-of-type(${i})`); n = n.parentElement; }
    return 'body > ' + partes.join(' > ');
  };
  const rot = el => (el.innerText || el.getAttribute('aria-label') || el.title || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const pegar = css => [...document.querySelectorAll(css)].filter(visivel).map(el => ({seletor: seletor(el), rotulo: rot(el), selecionado: el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-current') === 'page'}));
  return {expansiveis: pegar(expansiveis), sondas: pegar(sondas)};
};
const ASSINATURA = () => `${document.title}|${(document.querySelector('h1,h2')?.innerText || '').trim()}|${document.body.innerText.length}`;

export async function explorarSite({context, urlInicial, sementes = [], profundidade = 3, maxTelas = 25, onLog = () => {}, signal}) {
  const origem = new URL(urlInicial).origin;
  const telas = []; const pulados = []; const visto = new Set(); const moldes = new Map(); const fila = [];
  const jaPulado = new Set();
  const pular = (url, motivo) => { const k = motivo + '|' + url; if (!jaPulado.has(k)) { jaPulado.add(k); pulados.push({url, motivo}); } };
  const enfileirar = (item) => {
    const chave = item.url + '|' + JSON.stringify(item.passos);
    if (visto.has(chave)) return false; visto.add(chave); fila.push(item); return true;
  };
  for (const s of [urlInicial, ...sementes]) enfileirar({url: normalizarUrl(s, urlInicial), passos: [], profundidade: 0, pai: null, rotulo: 'Início', via: 'semente'});
  for (const item of fila) moldes.set(moldeDe(item.url), 1);
  let seq = 0;

  const abrir = async (page, item) => {
    const resp = await page.goto(item.url, {waitUntil: 'domcontentloaded', timeout: 20000});
    await page.waitForLoadState('networkidle', {timeout: 4000}).catch(() => {});
    if (resp && resp.status() >= 400) throw new Error(`HTTP ${resp.status()}`);
    for (const p of item.passos) { await page.locator(p.selector).first().click({timeout: 4000}); await page.waitForTimeout(400); }
  };
  const aceitarLink = (href, texto, base, paiId, nivel, novos, nav) => {
    let u; try { u = new URL(href, base); } catch { return; }
    if (!/^https?:$/.test(u.protocol)) { pular(href, 'esquema não web'); return; }
    if (u.origin !== origem) { pular(u.href, 'outra origem'); return; }
    if (ARQUIVO.test(u.pathname)) { pular(u.href, 'arquivo'); return; }
    if (RISCO.test(u.pathname) || RISCO.test(texto)) { pular(u.href, 'ação de risco'); return; }
    const url = normalizarUrl(u.href, base);
    novos.push({url, texto: texto || url, nivel, paiId, nav});
  };

  while (fila.length && telas.length < maxTelas) {
    if (signal?.aborted) break;
    const item = fila.shift(); const page = await context.newPage();
    try {
      await abrir(page, item);
      const urlReal = page.url().split('#')[0];
      const no = {id: 'n' + (++seq), url: urlReal, titulo: await page.title(), profundidade: item.profundidade, pai: item.pai, rotulo: item.rotulo, via: item.via, passos: item.passos, molde: moldeDe(urlReal)};
      telas.push(no); onLog(`Explorando (nível ${no.profundidade}): ${urlReal}${item.passos.length ? ` [${item.rotulo}]` : ''}`);
      if (item.profundidade >= profundidade) continue;
      const novos = []; const coletar = async () => { for (const l of await page.evaluate(COLETAR_LINKS)) aceitarLink(l.href, l.texto, urlReal, no.id, item.profundidade + 1, novos, l.nav); };
      await coletar();
      const marcados = await page.evaluate(MARCAR_ELEMENTOS, {expansiveis: '[aria-expanded="false"], [aria-haspopup]:not([aria-haspopup="false"]), [data-toggle=dropdown], [data-bs-toggle=dropdown]', sondas: '[role=tab], [role=menuitem]:not(a)'});
      for (const e of marcados.expansiveis.slice(0, MAX_EXPANSIVEIS)) {
        if (RISCO.test(e.rotulo)) { pular(e.rotulo, 'ação de risco'); continue; }
        try { await page.locator(e.seletor).first().click({timeout: 2000}); await page.waitForTimeout(300); await coletar(); } catch { /* menu que não abre fica de fora */ }
      }
      // Abas e itens de menu sem href: clique que muda a URL vira tela; clique que só troca o conteúdo vira estado da tela.
      const base = await page.evaluate(ASSINATURA); let sondados = 0;
      for (const s of marcados.sondas) {
        if (sondados >= MAX_SONDAS) break; if (s.selecionado || RISCO.test(s.rotulo)) continue; sondados++;
        try {
          await abrir(page, item); await page.locator(s.seletor).first().click({timeout: 3000}); await page.waitForTimeout(500);
          const depois = page.url().split('#')[0];
          if (normalizarUrl(depois, urlReal) !== normalizarUrl(urlReal, urlReal)) { novos.push({url: normalizarUrl(depois, urlReal), texto: s.rotulo, nivel: item.profundidade + 1, paiId: no.id}); continue; }
          if ((await page.evaluate(ASSINATURA)) !== base) enfileirar({url: item.url, passos: [...item.passos, {action: 'click', selector: s.seletor}], profundidade: item.profundidade + 1, pai: no.id, rotulo: s.rotulo, via: 'clique'});
        } catch { /* sonda que falha não derruba a exploração */ }
      }
      // Molde: detalhes do mesmo tipo (ids) entram uma vez. Só lista de conteúdo (fora do menu e fora da raiz) com muitos irmãos entra por amostra:
      // links de navegação são seções de verdade e entram todos, limitados apenas pelo máximo de telas.
      const porPai = new Map();
      for (const n of novos) { if (n.nav) continue; const pai = new URL(n.url).pathname.split('/').slice(0, -1).join('/'); porPai.set(pai, [...(porPai.get(pai) ?? []), n.url]); }
      const irmaos = new Map();
      for (const n of novos) {
        const molde = moldeDe(n.url);
        if (moldes.has(molde)) { if (visto.has(n.url + '|[]')) continue; pular(n.url, 'mesmo molde'); continue; }
        const pai = new URL(n.url).pathname.split('/').slice(0, -1).join('/');
        if (!n.nav && pai !== '' && (porPai.get(pai) ?? []).length > MAX_IRMAOS) { const c = (irmaos.get(pai) ?? 0) + 1; irmaos.set(pai, c); if (c > AMOSTRA_IRMAOS) { pular(n.url, 'muitos irmãos (amostra)'); continue; } }
        if (enfileirar({url: n.url, passos: [], profundidade: n.nivel, pai: n.paiId, rotulo: n.texto, via: 'link'})) moldes.set(molde, 1);
      }
    } catch (error) { pular(item.url, `falha ao abrir: ${error.message.split('\n')[0]}`); }
    finally { await page.close(); }
  }
  return {geradoEm: new Date().toISOString(), urlInicial, profundidade, maxTelas, limitado: fila.length > 0 && telas.length >= maxTelas, telas, pulados};
}

export function mapaParaMarkdown(mapa) {
  const filhos = new Map(); for (const t of mapa.telas) filhos.set(t.pai, [...(filhos.get(t.pai) ?? []), t]);
  const linhas = [`# Mapa de navegação`, '', `Início: ${mapa.urlInicial}. Profundidade ${mapa.profundidade}, máximo de ${mapa.maxTelas} telas. ${mapa.telas.length} telas mapeadas${mapa.limitado ? ', limitadas pelo máximo' : ''}.`, ''];
  const raiz = base => new URL(mapa.urlInicial).origin === new URL(base).origin;
  const imprimir = (pai, nivel) => { for (const t of filhos.get(pai) ?? []) { linhas.push(`${'  '.repeat(nivel)}- ${t.via === 'clique' ? `[estado] ${t.rotulo}` : t.rotulo || t.titulo} (${new URL(t.url).pathname}${t.via === 'clique' ? `, ${t.passos.length} clique(s)` : ''})`); imprimir(t.id, nivel + 1); } };
  const raizes = mapa.telas.filter(t => t.pai === null || !mapa.telas.some(x => x.id === t.pai)); const semPai = new Set(raizes.map(r => r.pai));
  for (const p of semPai) imprimir(p, 0);
  const porMotivo = new Map(); for (const p of mapa.pulados) porMotivo.set(p.motivo.replace(/:.*/, ''), [...(porMotivo.get(p.motivo.replace(/:.*/, '')) ?? []), p.url]);
  linhas.push('', '## Pulados', '');
  if (!porMotivo.size) linhas.push('Nada foi pulado.');
  for (const [motivo, lista] of porMotivo) linhas.push(`- ${motivo}: ${lista.length} (${[...new Set(lista)].slice(0, 5).join(', ')}${lista.length > 5 ? ', …' : ''})`);
  return linhas.join('\n') + '\n';
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const args = {sementes: []}; const a = process.argv.slice(2);
    for (let i = 0; i < a.length; i += 2) { assert(a[i].startsWith('--') && a[i + 1] !== undefined, `Argumento inválido: ${a[i]}`); const k = a[i].slice(2); if (k === 'semente') args.sementes.push(a[i + 1]); else args[k] = a[i + 1]; }
    assert(args.url && args.out, 'Use --url e --out.');
    const launch = {...(process.env.AUDIT_BROWSER_EXECUTABLE ? {executablePath: process.env.AUDIT_BROWSER_EXECUTABLE} : {}), ...(process.env.AUDIT_BROWSER_ARGS ? {args: JSON.parse(process.env.AUDIT_BROWSER_ARGS)} : {})};
    const browser = await chromium.launch({headless: true, ...launch});
    try {
      const context = await browser.newContext({locale: 'pt-BR', ...(args.storage ? {storageState: args.storage} : {})});
      const mapa = await explorarSite({context, urlInicial: args.url, sementes: args.sementes, profundidade: Number(args.profundidade ?? 3), maxTelas: Number(args.max ?? 25), onLog: l => console.log(l)});
      fs.mkdirSync(path.dirname(path.resolve(args.out)), {recursive: true}); fs.writeFileSync(args.out, JSON.stringify(mapa, null, 2) + '\n');
      console.log(`Mapa gravado: ${mapa.telas.length} telas, ${mapa.pulados.length} puladas${mapa.limitado ? ', limitado pelo máximo' : ''}.`);
    } finally { await browser.close(); }
  } catch (error) { console.error('Exploração não concluída: ' + error.message); process.exitCode = 1; }
}
