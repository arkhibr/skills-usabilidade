#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {assert, readJSON, writeJSON, classifyChange, finalizeFindings, groupFindings, summarizeDS} from './core.mjs';
import {validateReview, validateLocations} from './review.mjs';
import {validateRubric} from './rubric.mjs';
import {assignLane} from './lanes.mjs';
import {renderMarkdown, renderCSV} from './report.mjs';
import {renderSelfContained} from './images.mjs';
import {renderUserTestBrief} from './user-test-brief.mjs';

const help = `Finalizar a avaliação: aplica localizações, mescla o parecer e gera os relatórios. Node >=24.
  node scripts/finalize.mjs --input coleta/audit.json --output ./resultado-final
  Opcionais: --review parecer.json --messages rubrica-mensagens.json --locations localizacoes.json --client-profile pasta-do-perfil
  A pasta --output precisa ser nova (diferente da pasta da coleta, sem audit.json).`;
const OPTIONS = ['input', 'review', 'messages', 'locations', 'client-profile', 'output'];

export function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    assert(argv[i].startsWith('--'), 'Argumento inválido: ' + argv[i]);
    const key = argv[i].slice(2);
    if (key === 'help') {args.help = true; continue;}
    assert(OPTIONS.includes(key), 'Opção desconhecida: ' + key);
    assert(argv[i + 1] && !argv[i + 1].startsWith('--'), 'Opção sem valor: ' + key);
    args[key] = argv[++i];
  }
  if (!args.help) for (const key of ['input', 'output']) assert(args[key], 'Falta --' + key);
  return args;
}
// Item do parecer recebe a captura da linha de cobertura ou do passo da jornada correspondente, para posicionar o marcador.
// Região {selector} recebe a caixa do elemento de mesmo seletor no retrato da captura, e seletor ausente recusa o item.
export function attachCapture(item, coverage, {index = 0, readSnapshot = () => null} = {}) {
  for (const c of coverage) {
    if (c.screen !== item.screen || c.profile !== item.profile || c.viewport !== item.viewport) continue;
    const source = c.kind === 'journey' ? (c.steps ?? []).find(s => s.capture === item.state) : c.state === item.state ? c : null;
    if (!source?.screenshot) continue;
    let box = null;
    if (item.region?.selector) {
      box = (source.snapshot ? readSnapshot(source.snapshot)?.elements ?? [] : []).find(e => e.selector === item.region.selector)?.box ?? null;
      assert(box, `Parecer item ${index}: region seletor não encontrado no retrato da captura`);
    }
    return {...item, screenshot: source.screenshot, ...(source.pageHeight ? {pageHeight: source.pageHeight} : {}), ...(box ? {box} : {})};
  }
  assert(!item.region?.selector, `Parecer item ${index}: region seletor não encontrado no retrato da captura`);
  return item;
}
export async function finalize(args) {
  const input = path.resolve(args.input); const collection = path.dirname(input); const out = path.resolve(args.output);
  assert(fs.existsSync(input), 'audit.json da coleta não encontrado: ' + input);
  assert(out !== collection, '--output não pode ser a pasta da coleta. Escolha uma pasta nova.');
  assert(!fs.existsSync(path.join(out, 'audit.json')), 'Diretório já contém uma avaliação. Escolha novo --output para preservar o histórico.');
  const audit = readJSON(input);
  assert(Array.isArray(audit.findings) && Array.isArray(audit.coverage), 'audit.json inválido: faltam findings ou coverage.');
  const reviewItems = args.review ? readJSON(path.resolve(args.review)) : null;
  const rubricItems = args.messages ? readJSON(path.resolve(args.messages)) : null;
  const locationItems = args.locations ? readJSON(path.resolve(args.locations)) : null;
  let clientProfile = null; let clientProfilePath = null;
  if (args['client-profile']) {
    clientProfilePath = path.resolve(args['client-profile']);
    const file = path.join(clientProfilePath, 'perfil.json');
    assert(fs.existsSync(file), 'A pasta --client-profile precisa conter perfil.json: ' + clientProfilePath);
    clientProfile = readJSON(file);
  }
  // Validações antes de qualquer escrita
  const snapshots = new Map();
  const readSnapshot = rel => {
    if (!snapshots.has(rel)) { const file = path.join(collection, rel); snapshots.set(rel, fs.existsSync(file) ? readJSON(file) : null); }
    return snapshots.get(rel);
  };
  const reviewed = reviewItems ? validateReview(reviewItems, audit).map((item, index) => attachCapture(item, audit.coverage, {index, readSnapshot})) : [];
  const locations = locationItems ? validateLocations(locationItems, audit) : new Map();
  const messageRubric = rubricItems ? validateRubric(rubricItems, audit) : null;
  const added = finalizeFindings(reviewed, audit.sourceIndex, []).findings;
  assert(added.length === reviewed.length, 'Parecer contém itens que geram o mesmo achado (mesma heurística, tela, estado, perfil, viewport e região). Diferencie ou una os itens.');
  const merged = [...audit.findings, ...added].map(f => {
    const located = locations.get(f.id);
    const finding = {...f, ...(located ? {sourceLocation: located.sourceLocation, ...(located.note ? {locationNote: located.note} : {})} : {})};
    finding.change = classifyChange(finding, audit.sourceIndex);
    finding.lane = assignLane(finding);
    return finding;
  });
  fs.mkdirSync(out, {recursive: true});
  for (const dir of ['screens', 'snapshots']) if (fs.existsSync(path.join(collection, dir))) fs.cpSync(path.join(collection, dir), path.join(out, dir), {recursive: true});
  // audit.json não guarda o catálogo: os componentes são recuperados dos achados e do índice de consumidores
  const ids = new Set([...merged.map(f => f.component), ...Object.keys(audit.sourceIndex?.consumers ?? {})].filter(Boolean));
  const ds = {catalogComplete: audit.designSystem?.catalogComplete, components: [...ids].map(id => ({id}))};
  const result = {...audit, findings: merged, groups: groupFindings(merged),
    designSystemReview: summarizeDS(ds, merged, audit.sourceIndex),
    ...(clientProfile ? {clientProfile} : {}), ...(messageRubric ? {messageRubric} : {}),
    finalization: {generatedAt: new Date().toISOString(), review: reviewed.length, messageRubric: messageRubric?.items.length ?? 0, locations: locations.size, clientProfile: clientProfilePath ? path.basename(clientProfilePath) : null}};
  const html = await renderSelfContained(result, {screensDir: path.join(out, 'screens')});
  writeJSON(path.join(out, 'audit.json'), result);
  fs.writeFileSync(path.join(out, 'report.html'), html);
  fs.writeFileSync(path.join(out, 'summary.md'), renderMarkdown(result));
  fs.writeFileSync(path.join(out, 'findings.csv'), renderCSV(result));
  fs.writeFileSync(path.join(out, 'teste-com-usuarios.md'), renderUserTestBrief(result, clientProfile));
  console.log(JSON.stringify({output: out, findings: merged.length, review: reviewed.length, messageRubric: messageRubric?.items.length ?? 0, locations: locations.size}));
  return result;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {const args = parseArgs(process.argv.slice(2)); if (args.help) console.log(help); else await finalize(args);}
  catch (error) {console.error('Finalização não concluída: ' + error.message); process.exitCode = 1;}
}
