// Rubrica de mensagens de erro do Nielsen Norman Group aplicada às mensagens inventariadas na coleta.
// O Claude pontua cada mensagem de erro ou aviso nas 12 diretrizes, e a finalização valida, calcula a média e o conceito.
import {RUBRIC_ITEMS, gradeOf} from './message-guidelines.mjs';

const isStr = v => typeof v === 'string' && v.trim() !== '';
const validScore = v => v === null || (typeof v === 'number' && v >= 1 && v <= 4 && Number.isInteger(v * 2));
const average = values => Math.round(values.reduce((a, b) => a + b, 0) / values.length * 100) / 100;

// Mensagens existentes por captura, no formato tela|estado|perfil|viewport.
function inventory(audit) {
  const map = new Map();
  for (const c of audit?.coverage ?? []) {
    if (c.status === 'failed') continue;
    const caps = c.kind === 'journey' ? (c.steps ?? []).filter(s => s.status !== 'failed').map(s => ({state: s.capture, list: s.messageList})) : [{state: c.state, list: c.messageList}];
    for (const cap of caps) map.set([c.screen, cap.state, c.profile, c.viewport].join('|'), new Map((cap.list?.items ?? []).map(m => [m.id, m])));
  }
  return map;
}

export function validateRubric(items, audit) {
  if (!Array.isArray(items)) throw new Error('Rubrica de mensagens precisa ser uma lista de itens');
  const inv = inventory(audit); const seen = new Set();
  const scored = items.map((it, n) => {
    const bad = (field, reason) => { throw new Error(`Rubrica item ${n}: ${field} ${reason}`); };
    if (!it || typeof it !== 'object' || Array.isArray(it)) throw new Error(`Rubrica item ${n}: precisa ser um objeto`);
    for (const f of ['screen', 'state', 'profile', 'viewport', 'messageId']) if (!isStr(it[f])) bad(f, 'é obrigatório e precisa ser texto');
    const key = [it.screen, it.state, it.profile, it.viewport].join('|');
    if (!inv.has(key)) bad('screen', `"${key}" não existe na cobertura da coleta`);
    const message = inv.get(key).get(it.messageId);
    if (!message) bad('messageId', `"${it.messageId}" não existe no inventário de mensagens dessa captura`);
    if (seen.has(key + '|' + it.messageId)) bad('messageId', 'está duplicado'); seen.add(key + '|' + it.messageId);
    if (!it.scores || typeof it.scores !== 'object') bad('scores', 'é obrigatório');
    for (const id of RUBRIC_ITEMS) {
      if (!(id in it.scores)) bad('scores', `não traz a diretriz ${id}. Usar null quando ela não se aplica`);
      if (!validScore(it.scores[id])) bad('scores', `${id} precisa ser null ou nota de 1 a 4 com passo de meio ponto`);
    }
    for (const id of Object.keys(it.scores)) if (!RUBRIC_ITEMS.includes(id)) bad('scores', `traz ${id}, que não faz parte da rubrica`);
    const values = RUBRIC_ITEMS.map(id => it.scores[id]).filter(v => v !== null);
    if (!values.length) bad('scores', 'precisa ter ao menos uma nota');
    if ('comments' in it && (typeof it.comments !== 'object' || !Object.entries(it.comments).every(([id, t]) => RUBRIC_ITEMS.includes(id) && isStr(t)))) bad('comments', 'precisa associar ids da rubrica a textos');
    for (const id of RUBRIC_ITEMS) if (it.scores[id] !== null && it.scores[id] <= 2 && !isStr(it.comments?.[id])) bad('comments', `precisa justificar a nota ${it.scores[id]} em ${id}`);
    const avg = average(values); const grade = gradeOf(avg);
    return {screen: it.screen, state: it.state, profile: it.profile, viewport: it.viewport, messageId: it.messageId, text: message.masked ? '' : message.text, kind: message.kind,
      scores: it.scores, comments: it.comments ?? {}, applicable: values.length, average: avg, grade: grade.grade};
  });
  const all = scored.map(s => s.average);
  const byGuideline = Object.fromEntries(RUBRIC_ITEMS.map(id => { const v = scored.map(s => s.scores[id]).filter(x => x !== null); return [id, v.length ? average(v) : null]; }));
  const overall = all.length ? average(all) : null;
  return {items: scored, byGuideline, average: overall, grade: overall === null ? null : gradeOf(overall).grade};
}
