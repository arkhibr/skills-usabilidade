import {isGuideline} from './message-guidelines.mjs';
import {MESSAGE_KINDS} from './messages.mjs';
const SEVERITY = {critico: 'critical', alto: 'serious', medio: 'moderate', baixo: 'minor'};
const TEXT_FIELDS = ['title', 'observed', 'interpretation', 'heuristicRationale', 'proposal', 'validation', 'learning'];
const MIN_TEXT = 20;
const fail = (prefix, n, field, reason) => { throw new Error(`${prefix} item ${n}: ${field} ${reason}`); };
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const isStr = v => typeof v === 'string' && v.trim() !== '';
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const list = (items, label) => {
  if (!Array.isArray(items)) throw new Error(`${label} precisa ser uma lista de itens`);
  return items;
};

// caminho/relativo:linha. O caminho aceita espaço, mas não pode ser absoluto nem conter o segmento "..".
const LOCATION_RULE = 'precisa estar no formato caminho/relativo:linha, sem caminho absoluto e sem segmento ..';
const validLocation = v => {
  const m = isStr(v) && /^(\S(?:.*\S)?):([1-9]\d*)$/.exec(v); if (!m) return false;
  const file = m[1];
  return !/^([\\/]|[A-Za-z]:)/.test(file) && !file.split(/[\\/]/).includes('..');
};

const validRegion = r => {
  if (!isObj(r)) return false;
  const rect = ['x', 'y', 'width', 'height'].some(k => k in r);
  if ('selector' in r) return !rect && isStr(r.selector) && Object.keys(r).length === 1;
  return ['x', 'y', 'width', 'height'].every(k => isNum(r[k]) && r[k] >= 0) && r.width > 0 && r.height > 0;
};

const targets = audit => {
  const rows = (audit?.coverage ?? []).filter(c => c.status !== 'failed');
  const t = [];
  for (const c of rows) {
    if (c.kind === 'journey') for (const s of c.steps ?? []) { if (s.status !== 'failed') t.push({screen: c.screen, state: s.capture, profile: c.profile, viewport: c.viewport}); }
    else t.push({screen: c.screen, state: c.state, profile: c.profile, viewport: c.viewport});
  }
  return t;
};

export function validateReview(items, audit) {
  const t = targets(audit);
  const byId = new Map((audit?.findings ?? []).map(f => [f.id, f]));
  return list(items, 'Parecer').map((it, n) => {
    const bad = (field, reason) => fail('Parecer', n, field, reason);
    if (!isObj(it)) throw new Error(`Parecer item ${n}: precisa ser um objeto`);
    for (const f of TEXT_FIELDS) {
      if (!isStr(it[f])) bad(f, 'é obrigatório e precisa ser texto');
      if (it[f].trim().length < MIN_TEXT) bad(f, `precisa ter ao menos ${MIN_TEXT} caracteres`);
    }
    if (!Number.isInteger(it.heuristic) || it.heuristic < 1 || it.heuristic > 10) bad('heuristic', 'precisa ser um inteiro de 1 a 10');
    if (!Object.hasOwn(SEVERITY, it.usabilitySeverity)) bad('usabilitySeverity', 'precisa ser critico, alto, medio ou baixo');
    if (!Array.isArray(it.alternatives) || !it.alternatives.length) bad('alternatives', 'precisa ter ao menos 1 alternativa');
    if (!it.alternatives.every(isStr)) bad('alternatives', 'precisa conter apenas textos não vazios');
    // cada campo de cobertura é verificado em cascata para apontar o primeiro que não existe
    let pool = t;
    for (const f of ['screen', 'state', 'profile', 'viewport']) {
      if (!isStr(it[f])) bad(f, 'é obrigatório e precisa ser texto');
      pool = pool.filter(x => x[f] === it[f]);
      if (!pool.length) bad(f, `"${it[f]}" não existe na cobertura da coleta`);
    }
    if (!validRegion(it.region)) bad('region', 'precisa ser {selector} não vazio ou {x, y, width, height} com números não negativos e largura e altura maiores que zero');
    if ('expectedBehavior' in it) {
      if (!isStr(it.expectedBehavior)) bad('expectedBehavior', 'precisa ser texto');
      if (it.expectedBehavior.trim().length < MIN_TEXT) bad('expectedBehavior', `precisa ter ao menos ${MIN_TEXT} caracteres`);
    }
    if ('changeTypes' in it && !(Array.isArray(it.changeTypes) && it.changeTypes.every(isStr))) bad('changeTypes', 'precisa ser uma lista de textos');
    if ('sourceLocation' in it && !validLocation(it.sourceLocation)) bad('sourceLocation', LOCATION_RULE);
    if ('messageGuidelines' in it) {
      if (!Array.isArray(it.messageGuidelines) || !it.messageGuidelines.length || !it.messageGuidelines.every(isStr)) bad('messageGuidelines', 'precisa ser uma lista não vazia de ids de diretriz, como E-C3');
      for (const id of it.messageGuidelines) if (!isGuideline(id)) bad('messageGuidelines', `cita a diretriz ${id}, que não existe em references/mensagens.md`);
    }
    if ('messageKind' in it && !MESSAGE_KINDS.includes(it.messageKind)) bad('messageKind', `precisa ser um destes valores: ${MESSAGE_KINDS.join(', ')}`);
    if ('messageKind' in it && !('messageGuidelines' in it)) bad('messageGuidelines', 'é obrigatório quando messageKind é informado');
    if ('measured' in it && typeof it.measured !== 'boolean') bad('measured', 'precisa ser verdadeiro ou falso');
    if ('relatedFindings' in it) {
      if (!Array.isArray(it.relatedFindings) || !it.relatedFindings.every(isStr)) bad('relatedFindings', 'precisa ser uma lista de ids de achados');
      for (const id of it.relatedFindings) if (!byId.has(id)) bad('relatedFindings', `cita o achado ${id}, que não existe na coleta`);
    }
    if (it.measured === true && !(it.relatedFindings ?? []).some(id => byId.get(id)?.status === 'confirmed')) bad('measured', 'exige relatedFindings com ao menos um achado confirmado da coleta');
    return {...it, category: 'usability', rule: `heuristic-${it.heuristic}`, status: it.measured === true ? 'confirmed' : 'hypothesis',
      severity: SEVERITY[it.usabilitySeverity], heuristic: it.heuristic, usabilitySeverity: it.usabilitySeverity,
      ...(it.region.selector ? {selector: it.region.selector} : {})};
  });
}

export function validateLocations(items, audit) {
  const ids = new Set((audit?.findings ?? []).map(f => f.id));
  const out = new Map();
  list(items, 'Localizações').forEach((it, n) => {
    const bad = (field, reason) => fail('Localização', n, field, reason);
    if (!isObj(it)) throw new Error(`Localização item ${n}: precisa ser um objeto`);
    if (!isStr(it.findingId)) bad('findingId', 'é obrigatório e precisa ser texto');
    if (!ids.has(it.findingId)) bad('findingId', `"${it.findingId}" não existe no audit.json`);
    if (out.has(it.findingId)) bad('findingId', `"${it.findingId}" está duplicado`);
    if (!validLocation(it.sourceLocation)) bad('sourceLocation', LOCATION_RULE);
    if ('note' in it && !isStr(it.note)) bad('note', 'precisa ser texto não vazio');
    out.set(it.findingId, {sourceLocation: it.sourceLocation, ...('note' in it ? {note: it.note} : {})});
  });
  return out;
}
