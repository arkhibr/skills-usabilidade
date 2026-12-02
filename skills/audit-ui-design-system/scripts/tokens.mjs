import fs from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';

const fmt = (r, g, b, a) => a >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${a})`;
export function normalizeColor(value) {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  const hex = v.match(/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (hex) {
    let h = hex[1];
    if (h.length <= 4) h = [...h].map(c => c + c).join('');
    const n = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
    const a = h.length === 8 ? Math.round(parseInt(h.slice(6, 8), 16) / 255 * 100) / 100 : 1;
    return fmt(...n, a);
  }
  const fn = v.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(\d*\.?\d+)\s*)?\)$/i);
  if (!fn) return null;
  const [r, g, b] = fn.slice(1, 4).map(Number);
  if ([r, g, b].some(c => c > 255)) return null;
  const a = fn[4] === undefined ? 1 : Number(fn[4]);
  return a > 1 ? null : fmt(r, g, b, a);
}

function inferType(name, value) {
  if (normalizeColor(value)) return 'color';
  if (/^-?\d*\.?\d+(px|rem|em|%)$/i.test(value.trim())) return 'dimension';
  if (/font/i.test(name) || /["']/.test(value)) return 'font';
  return 'unknown';
}

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    if (entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (/\.s?css$/i.test(entry.name)) files.push(full);
  }
  return files.sort();
}

function fromPostcss(text, file) {
  const out = [];
  postcss.parse(text, {from: file}).walkDecls(decl => {
    const parent = decl.parent;
    const topLevel = parent.type === 'root' || (parent.type === 'rule' && parent.parent?.type === 'root');
    if (!topLevel) return;
    const isVar = decl.prop.startsWith('--'), isScss = decl.prop.startsWith('$') && parent.type === 'root';
    if (isVar || isScss) out.push({prop: decl.prop, value: decl.value.replace(/\s*!(default|global)\b/gi, '').trim(), line: decl.source?.start?.line ?? 1});
  });
  return out;
}
function fromLines(text) {
  const out = []; let depth = 0;
  text.split(/\r?\n/).forEach((line, i) => {
    const m = line.match(/^\s*(--[\w-]+|\$[\w-]+)\s*:\s*([^;{}]+?)\s*(?:!default\s*)?;/);
    if (m && ((m[1][0] === '$' && depth === 0) || (m[1][0] === '-' && depth <= 1))) out.push({prop: m[1], value: m[2], line: i + 1});
    depth = Math.max(0, depth + (line.match(/\{/g)?.length ?? 0) - (line.match(/\}/g)?.length ?? 0));
  });
  return out;
}

export function extractCssTokens(root) {
  const tokens = [], unsupported = [];
  for (const full of walk(root)) {
    const rel = path.relative(root, full), text = fs.readFileSync(full, 'utf8');
    let decls;
    try { decls = fromPostcss(text, full); }
    catch (error) {
      if (!/\.scss$/i.test(full)) { unsupported.push({file: rel, reason: 'CSS inválido: ' + (error.reason ?? error.message)}); continue; }
      try { decls = fromLines(text); }
      catch (e) { unsupported.push({file: rel, reason: 'SCSS não suportado: ' + e.message}); continue; }
    }
    for (const d of decls) {
      const name = d.prop.replace(/^(--|\$)/, '');
      tokens.push({name, value: d.value, type: inferType(name, d.value), ...(d.prop.startsWith('--') ? {cssVariable: d.prop} : {}),
        origin: 'code', reviewed: true, source: rel, pointer: `${rel}:${d.line}`});
    }
  }
  return {tokens, unsupported};
}
