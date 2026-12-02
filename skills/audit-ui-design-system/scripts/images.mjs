// Capturas embutidas no relatório como data: URI, dentro do limite de 16 MB do HTML autocontido.
// Ordem de redução: PNG original, JPEG qualidade 80, JPEG qualidade 60, largura reduzida a 1366 px. A conversão usa canvas no Chromium.
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright';
import {renderReport} from './report.mjs';

export const REPORT_LIMIT = 16 * 1024 * 1024;
export const SIZE_ERROR = 'Relatório excede 16 MB mesmo após redução das capturas. Reduza o número de telas por execução.';
const STAGES = [{quality: 0.8}, {quality: 0.6}, {quality: 0.6, width: 1366}];
const PNG_URI = 'data:image/png;base64,';
const base64Length = bytes => 4 * Math.ceil(bytes / 3);
const entryCost = (file, uri) => file.length + uri.length + 6;
const sourceOf = (screensDir, file) => path.join(screensDir, path.basename(file));

export function pngSize(buffer) {
  if (buffer.length < 24 || buffer.readUInt32BE(0) !== 0x89504e47 || buffer.toString('ascii', 12, 16) !== 'IHDR') return null;
  return {width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20)};
}
export function imageSizes(screensDir, files) {
  const sizes = {};
  for (const file of new Set(files.filter(Boolean))) {
    const source = sourceOf(screensDir, file); if (!fs.existsSync(source)) continue;
    const fd = fs.openSync(source, 'r'); const head = Buffer.alloc(24);
    try {fs.readSync(fd, head, 0, 24, 0);} finally {fs.closeSync(fd);}
    const size = pngSize(head); if (size) sizes[file] = size;
  }
  return sizes;
}
export function reportImages(result) {
  const files = new Set();
  for (const c of result.coverage ?? []) {
    if (c.screenshot) files.add(c.screenshot);
    for (const s of c.steps ?? []) if (s.screenshot) files.add(s.screenshot);
  }
  for (const f of result.findings ?? []) if (f.screenshot) files.add(f.screenshot);
  return [...files];
}
async function convert(page, buffer, {quality, width}) {
  return page.evaluate(async ({data, quality, width}) => {
    const img = new Image(); img.src = data; await img.decode();
    const scale = width ? Math.min(1, width / img.naturalWidth) : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  }, {data: PNG_URI + buffer.toString('base64'), quality, width}).catch(() => PNG_URI + buffer.toString('base64'));
}
export async function prepareImages(screensDir, files, {maxBytes = REPORT_LIMIT} = {}) {
  const sources = [...new Set(files.filter(Boolean))].map(file => ({file, source: sourceOf(screensDir, file)})).filter(s => fs.existsSync(s.source));
  const pngTotal = sources.reduce((sum, s) => sum + s.file.length + 6 + PNG_URI.length + base64Length(fs.statSync(s.source).size), 0);
  if (pngTotal <= maxBytes) return Object.fromEntries(sources.map(s => [s.file, PNG_URI + fs.readFileSync(s.source).toString('base64')]));
  if (maxBytes <= 0) throw new Error(SIZE_ERROR);
  const wide = sources.some(s => (imageSizes(screensDir, [s.file])[s.file]?.width ?? Infinity) > 1366);
  const browser = await chromium.launch({headless: true,
    ...(process.env.AUDIT_BROWSER_EXECUTABLE ? {executablePath: process.env.AUDIT_BROWSER_EXECUTABLE} : {}),
    ...(process.env.AUDIT_BROWSER_ARGS ? {args: JSON.parse(process.env.AUDIT_BROWSER_ARGS)} : {})});
  try {
    const page = await browser.newPage();
    for (const stage of STAGES) {
      if (stage.width && !wide) break;
      const images = {}; let total = 0;
      for (const {file, source} of sources) {
        images[file] = await convert(page, fs.readFileSync(source), stage);
        total += entryCost(file, images[file]);
        if (total > maxBytes) break;
      }
      if (total <= maxBytes) return images;
    }
  } finally {await browser.close();}
  throw new Error(SIZE_ERROR);
}
// Relatório final: orçamento das imagens = 16 MB menos o HTML sem imagens, e conferência do tamanho do HTML completo.
export async function renderSelfContained(result, {screensDir}) {
  const files = reportImages(result); const sizes = imageSizes(screensDir, files);
  const bare = Buffer.byteLength(renderReport(result, {images: {}, sizes}));
  const images = await prepareImages(screensDir, files, {maxBytes: REPORT_LIMIT - bare});
  const html = renderReport(result, {images, sizes});
  if (Buffer.byteLength(html) > REPORT_LIMIT) throw new Error(SIZE_ERROR);
  return html;
}
