#!/usr/bin/env node
// Busca de candidatos no código: para cada achado, lista arquivo:linha onde o seletor, o texto ou a cor divergente aparecem.
// Não decide nada: o Claude confirma os candidatos e grava localizacoes.json. Não clona repositórios.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {assert, readJSON, writeJSON} from './core.mjs';
import {UTILITY} from './consistency.mjs';
import {normalizeColor} from './tokens.mjs';

const help = `Buscar candidatos de localização no código-fonte. Node >=24.
  node scripts/locate.mjs --audit coleta/audit.json --source ./repo [--source ./outro-repo] --output candidatos.json
  Opcional: --max 10 (candidatos por achado). O clone dos repositórios é feito antes, somente leitura.`;
const EXTENSIONS = new Set(['.aspx', '.ascx', '.master', '.cshtml', '.html', '.ts', '.tsx', '.jsx', '.js', '.css', '.scss', '.cs', '.vb']);
const IGNORED_DIRS = new Set(['node_modules', 'bin', 'obj', 'dist', '.git']);
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_TEXT = 40;
const MAX_MATCH = 200;
// Prioridade dos termos: id > classe > atributo > texto > cor.
const PRIORITY = {id: 5, classe: 4, atributo: 3, texto: 2, cor: 1};
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const word = s => new RegExp(`(?<![\\w-])${escape(s)}(?![\\w-])`);

function walk(root, rel, files, skipped) {
  for (const entry of fs.readdirSync(path.join(root, rel), {withFileTypes: true})) {
    const next = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) { if (!IGNORED_DIRS.has(entry.name) && next !== 'wwwroot/lib' && !next.endsWith('/wwwroot/lib')) walk(root, next, files, skipped); continue; }
    if (!entry.isFile() || !EXTENSIONS.has(path.extname(entry.name).toLowerCase())) continue;
    const label = `${path.basename(root)}/${next}`;
    if (fs.statSync(path.join(root, next)).size > MAX_BYTES) { skipped.push({file: label, reason: 'file-too-large'}); continue; }
    files.push({file: label, lines: fs.readFileSync(path.join(root, next), 'utf8').split(/\r\n|\n|\r/)});
  }
}
export function loadSources(roots) {
  const files = []; const skipped = [];
  for (const root of roots) { const abs = path.resolve(root); assert(fs.existsSync(abs) && fs.statSync(abs).isDirectory(), `Pasta de código inexistente: ${root}`); walk(abs, '', files, skipped); }
  files.sort((a, b) => a.file < b.file ? -1 : a.file > b.file ? 1 : 0);
  return {files, skipped};
}

// Seletor sem sufixos do Playwright, dividido nos alvos do axe, com id, classes e atributos extraídos.
export function selectorTerms(selector) {
  const terms = []; const seen = new Set();
  const add = (kind, value, label = value) => { if (value && !seen.has(kind + value)) { seen.add(kind + value); terms.push({kind, value, label, test: word(value)}); } };
  for (const part of String(selector ?? '').split(' >>> ')) {
    let s = part.replace(/\s*>>\s*nth=\d+/g, '').replace(/\s*>>\s*[^>]*$/g, '');
    s = s.replace(/\[([\w:-]+)\s*(?:[~|^$*]?=\s*(?:"([^"]*)"|'([^']*)'|([^\]\s]+)))?\s*i?\]/g, (_, name, a, b, c) => {
      if (/^data-/.test(name) || name === 'name') { const v = a ?? b ?? c; add('atributo', v ?? name, v === undefined ? name : `${name}=${v}`); }
      return ' ';
    });
    s = s.replace(/"[^"]*"|'[^']*'/g, ' ');
    for (const m of s.matchAll(/#((?:\\.|[\w-])+)/g)) add('id', m[1].replace(/\\/g, ''));
    for (const m of s.matchAll(/\.((?:\\.|[\w-])+)/g)) { const c = m[1].replace(/\\/g, ''); if (!UTILITY.test(c)) add('classe', c); }
  }
  return terms;
}
function colorTerms(finding) {
  const {actual, expected} = finding;
  const pairs = typeof actual === 'string' ? [[null, actual]] : actual && typeof actual === 'object' ? Object.entries(actual).filter(([key]) => /color/.test(key)) : [];
  const terms = []; const seen = new Set();
  for (const [key, raw] of pairs) {
    const color = normalizeColor(raw);
    if (!color || color.startsWith('rgba') || seen.has(color)) continue;
    const reference = key === null ? expected : expected && typeof expected === 'object' ? expected[key] : undefined;
    if (normalizeColor(reference) === color) continue;
    seen.add(color);
    const [r, g, b] = color.match(/\d+/g).map(Number);
    const hex = [r, g, b].map(n => n.toString(16).padStart(2, '0')).join('');
    const forms = [`#${hex}`]; if ([...hex].every((c, i) => i % 2 === 0 || c === hex[i - 1])) forms.push(`#${hex[0]}${hex[2]}${hex[4]}`);
    const hexRe = forms.map(f => escape(f)).join('|');
    terms.push({kind: 'cor', value: color, label: `${color} (#${hex})`,
      test: new RegExp(`(?:(?:${hexRe})(?![0-9a-f])|rgba?\\(\\s*${r}\\s*,\\s*${g}\\s*,\\s*${b}\\s*[,)])`, 'i')});
  }
  return terms;
}
function textTerm(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT).trim();
  return t ? [{kind: 'texto', value: t, label: t, test: {test: line => line.replace(/\s+/g, ' ').includes(t)}}] : [];
}

export function searchIndex(index, finding, {max = 10, text} = {}) {
  const terms = [...selectorTerms(finding.selector), ...textTerm(text), ...colorTerms(finding)];
  if (!terms.length) return [];
  const hits = [];
  for (const {file, lines} of index.files) {
    lines.forEach((line, i) => {
      const matched = terms.filter(t => t.test.test(line));
      if (!matched.length) return;
      const best = Math.max(...matched.map(t => PRIORITY[t.kind]));
      hits.push({file, line: i + 1, match: line.trim().slice(0, MAX_MATCH), reason: matched.map(t => `${t.kind} ${t.label}`).join(', '), best});
    });
  }
  hits.sort((a, b) => b.best - a.best || (a.file < b.file ? -1 : a.file > b.file ? 1 : 0) || a.line - b.line);
  return hits.slice(0, max).map(({best, ...c}) => c);
}
export const findCandidates = (roots, finding, options) => searchIndex(loadSources(roots), finding, options);

// Texto visível do elemento do achado, lido do retrato da captura correspondente.
function snapshotText(audit, auditDir, cache, finding) {
  if (!finding.selector) return undefined;
  const same = c => c.screen === finding.screen && c.profile === finding.profile && c.viewport === finding.viewport;
  let rel = null;
  for (const row of audit.coverage ?? []) {
    if (!same(row)) continue;
    if (row.kind === 'journey') rel ??= (row.steps ?? []).find(s => s.capture === finding.state && s.snapshot)?.snapshot ?? null;
    else if (row.state === finding.state && row.snapshot) rel ??= row.snapshot;
  }
  if (!rel) return undefined;
  const file = path.join(auditDir, rel);
  if (!cache.has(file)) cache.set(file, fs.existsSync(file) ? readJSON(file).elements ?? [] : []);
  const elements = cache.get(file);
  const bare = finding.selector.split(' >>> ').at(-1).replace(/\s*>>\s*nth=\d+/g, '');
  return (elements.find(e => e.selector === finding.selector) ?? elements.find(e => e.selector === bare))?.text || undefined;
}

const OPTIONS = ['audit', 'source', 'output', 'max'];
export function parseArgs(argv) {
  const args = {source: []};
  for (let i = 0; i < argv.length; i++) {
    assert(argv[i].startsWith('--'), 'Argumento inválido: ' + argv[i]);
    const key = argv[i].slice(2);
    if (key === 'help') { args.help = true; continue; }
    assert(OPTIONS.includes(key), 'Opção desconhecida: ' + key);
    assert(argv[i + 1] && !argv[i + 1].startsWith('--'), 'Opção sem valor: ' + key);
    if (key === 'source') args.source.push(argv[++i]); else args[key] = argv[++i];
  }
  if (!args.help) { for (const key of ['audit', 'output']) assert(args[key], 'Falta --' + key); assert(args.source.length, 'Falta --source'); }
  if (args.max !== undefined) { args.max = Number(args.max); assert(Number.isInteger(args.max) && args.max > 0, '--max precisa ser um inteiro positivo'); }
  return args;
}
export function locate(args) {
  const auditFile = path.resolve(args.audit); const audit = readJSON(auditFile); const auditDir = path.dirname(auditFile);
  const index = loadSources(args.source); const cache = new Map(); const candidates = {};
  for (const finding of audit.findings ?? []) candidates[finding.id] = searchIndex(index, finding, {max: args.max, text: snapshotText(audit, auditDir, cache, finding)});
  const result = {generatedAt: new Date().toISOString(), sources: args.source.map(s => path.resolve(s)), candidates, skipped: index.skipped};
  writeJSON(path.resolve(args.output), result);
  console.log(JSON.stringify({output: path.resolve(args.output), findings: Object.keys(candidates).length, withCandidates: Object.values(candidates).filter(c => c.length).length, skipped: index.skipped.length}));
  return result;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { const args = parseArgs(process.argv.slice(2)); if (args.help) console.log(help); else locate(args); }
  catch (error) { console.error('Busca não concluída: ' + error.message); process.exitCode = 1; }
}
