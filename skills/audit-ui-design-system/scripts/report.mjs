import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {LANE_DISPLAY, LANE_LABELS} from './lanes.mjs';
import {LABELS, label} from './labels.mjs';
import {RUBRIC_ITEMS} from './message-guidelines.mjs';
export const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export const safeJSON = value => JSON.stringify(value).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');
export function renderCSV(result) {
  const cell = value => {
    let text = typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value ?? '');
    if (/^[\s]*[=+@-]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const modules = new Map((result.coverage ?? []).map(c => [c.screen, c.module]));
  const rows = [['id', 'category', 'status', 'severity', 'screen', 'state', 'component', 'rule', 'title', 'change_types', 'complexity', 'confidence', 'source_location', 'recommendation', 'lane', 'heuristic', 'usability_severity', 'profile', 'module']];
  for (const f of result.findings) rows.push([f.id, f.category, f.status, f.severity, f.screen, f.state, f.component, f.rule, f.title, f.change.types.join(', '), f.change.level, f.change.confidence, f.sourceLocation, f.recommendation, f.lane, f.heuristic, f.usabilitySeverity, f.profile, modules.get(f.screen)]);
  return '\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
// Mensagens inventariadas na coleta, por tipo. Cada linha da cobertura guarda o resumo em `messages`.
export function messageRows(result) {
  const rows = [];
  for (const c of result.coverage ?? []) {
    const caps = c.kind === 'journey' ? (c.steps ?? []).map(s => ({state: s.capture, list: s.messageList})) : [{state: c.state, list: c.messageList}];
    for (const cap of caps) for (const m of cap.list?.items ?? []) rows.push({module: c.module, screen: c.title ?? c.screen, profile: c.profile, viewport: c.viewport, state: cap.state, ...m});
  }
  return rows;
}
function messageLines(result) {
  const rows = messageRows(result);
  const orphan = (result.coverage ?? []).reduce((n, c) => n + (c.messages?.invalidFieldsWithoutMessage ?? 0), 0);
  if (!rows.length && !orphan) return ['## Mensagens', '', 'Nenhuma mensagem exibida nos estados coletados. Para avaliar mensagens de erro, sucesso ou estado vazio, declarar no targets.json os estados que as provocam.', ''];
  const byKind = {}; for (const m of rows) byKind[m.kind] = (byKind[m.kind] ?? 0) + 1;
  return ['## Mensagens', '', `Mensagens inventariadas: ${rows.length}. ${Object.entries(byKind).map(([k, n]) => `${label('messageKind', k)}: ${n}`).join('. ')}.${orphan ? ` Campos marcados com erro sem texto associado: ${orphan}.` : ''}`, '',
    '| Tela | Estado | Tipo | Apresentação | Texto |', '| --- | --- | --- | --- | --- |',
    ...rows.map(m => `| ${m.screen} | ${m.state} | ${label('messageKind', m.kind)} | ${label('messagePresentation', m.presentation)} | ${(m.masked ? '[mascarado]' : m.text).replaceAll('|', '\\|')} |`), '',
    ...rubricLines(result.messageRubric)];
}
function rubricLines(r) {
  if (!r?.items.length) return [];
  const cell = v => v === null || v === undefined ? 'n/a' : String(v).replace('.', ',');
  return ['### Rubrica de mensagens de erro', '', `Média geral ${cell(r.average)}, conceito ${r.grade}, em ${r.items.length} mensagem(ns) pontuada(s) nas 12 diretrizes do Nielsen Norman Group. Nota 4 é excelente e 1 é ruim.`, '',
    `| Mensagem | ${RUBRIC_ITEMS.join(' | ')} | Média | Conceito |`, `| --- | ${RUBRIC_ITEMS.map(() => '---').join(' | ')} | --- | --- |`,
    ...r.items.map(i => `| ${i.screen}/${i.state}: ${(i.text || i.messageId).slice(0, 60).replaceAll('|', '\\|')} | ${RUBRIC_ITEMS.map(id => cell(i.scores[id])).join(' | ')} | ${cell(i.average)} | ${i.grade} |`),
    `| Média por diretriz | ${RUBRIC_ITEMS.map(id => cell(r.byGuideline[id])).join(' | ')} | ${cell(r.average)} | ${r.grade} |`, ''];
}
const lower = text => String(text ?? '—').toLocaleLowerCase('pt-BR');
const counted = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export function renderMarkdown(result) {
  const count = status => result.findings.filter(f => f.status === status).length;
  const complete = result.coverage.filter(s => s.status === 'evaluated').length;
  const lines = [`# Avaliação de interfaces — ${result.designSystem.name}`, '',
    `Execução: ${result.generatedAt}. Cobertura: ${complete}/${result.coverage.length} cenários executados integralmente.`, '',
    `Achados: ${counted(count('confirmed'), 'confirmado', 'confirmados')}, ${counted(count('needs-review'), 'pendente de revisão', 'pendentes de revisão')} e ${counted(count('hypothesis'), 'hipótese', 'hipóteses')}.`, '',
    ...(result.findings.some(f => f.lane) ? ['Filas de esforço:', '', ...LANE_DISPLAY.map(l => `- ${LANE_LABELS[l]}: ${result.findings.filter(f => f.lane === l).length}`), ''] : []),
    'A avaliação é heurística e não verifica acessibilidade WCAG. Abrir report.html para filtros e evidências.', '',
    ...messageLines(result),
    '## Achados', ''];
  for (const f of result.findings) lines.push(`### ${f.id} — ${f.title}`, '',
    `- Evidência: ${lower(label('status', f.status))}. Severidade: ${lower(label('severity', f.severity))}.${f.usabilitySeverity ? ` Severidade heurística: ${lower(label('usabilitySeverity', f.usabilitySeverity))}, previsão do avaliador.` : ''}`,
    `- Local: ${f.screen ?? f.sourceLocation ?? 'parecer'} / ${f.state ?? '—'}.`,
    `- Impacto: ${f.impact ?? 'Consultar evidências.'}`, `- Recomendação: ${f.recommendation ?? f.proposal}`,
    ...(f.messageGuidelines?.length ? [`- Diretrizes de mensagem: ${f.messageGuidelines.map(id => `${id} (${LABELS.messageGuideline[id]?.text ?? id})`).join(' ')}`] : []),
    `- Mudança sugerida: ${f.change.types.map(t => label('kind', t)).join(', ')}. Complexidade: ${label('level', f.change.level)}. Confiança: ${label('level', f.change.confidence)}.`, '');
  lines.push('## Cobertura e limitações', '', ...result.warnings.map(w => `- ${w}`), ...result.limitations.map(w => `- ${w}`), '');
  return lines.join('\n');
}
const asset = name => fs.readFileSync(fileURLToPath(new URL('../assets/report/' + name, import.meta.url)), 'utf8');
const CSS = asset('report.css'); const CLIENT = asset('report-client.js');
const FILTER_STATUS = ['confirmed', 'needs-review', 'hypothesis'].map(v => [v, LABELS.status[v]]);
const CODE_ENTRY = '__codigo__';
const options = (pairs, all) => `<option value="">${all}</option>` + pairs.map(([v, l]) => `<option value="${escapeHTML(v)}">${escapeHTML(l)}</option>`).join('');
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const distinct = values => [...new Set(values.filter(v => v !== undefined && v !== null && v !== ''))];
// O HTML embute só o nome do perfil do cliente. Nos campos que podem citar arquivos da máquina (avisos, fontes, raiz do código,
// erros de cobertura e finalização), o caminho absoluto vira o nome do arquivo. Seletores e textos dos achados ficam intactos.
const ABSOLUTE = /(?<![\w:/.\\-])(?:\/(?:[^\s/"'()<>]+\/)+[^\s/"'()<>]*|[A-Za-z]:\\(?:[^\s\\"'()<>]+\\)+[^\s\\"'()<>]*)/g;
const scrub = value => typeof value === 'string' ? value.replace(ABSOLUTE, m => path.win32.basename(m.replace(/[\\/]+$/, '')))
  : Array.isArray(value) ? value.map(scrub) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrub(v)])) : value;
export function embeddable(result) {
  const {clientProfile, ...rest} = result;
  const name = clientProfile ? clientProfile.nome ?? clientProfile.name : null;
  return {...rest, ...(name ? {clientProfile: {nome: name}} : {}),
    ...Object.fromEntries(['warnings', 'limitations', 'designSystem', 'finalization', 'configuration'].filter(k => k in rest).map(k => [k, scrub(rest[k])])),
    ...(rest.sourceIndex ? {sourceIndex: {...rest.sourceIndex, root: scrub(rest.sourceIndex.root)}} : {}),
    ...(rest.coverage ? {coverage: rest.coverage.map(c => c.error ? {...c, error: scrub(c.error)} : c)} : {})};
}
// Relatório navegável: faixa de filas e filtros, árvore módulo > tela ou jornada, captura com marcadores e painel do achado.
// Capturas chegam prontas em images (data: URI por caminho relativo) e sizes (largura e altura originais), ver images.mjs.
export function renderReport(result, {images = {}, sizes = {}} = {}) {
  const findings = result.findings ?? []; const coverage = result.coverage ?? [];
  const moduleOf = new Map(coverage.map(c => [c.screen, c.module || 'Sem módulo']));
  const modules = distinct([...coverage.map(c => c.module || 'Sem módulo'), ...findings.filter(f => f.screen).map(f => moduleOf.get(f.screen) || f.module || 'Sem módulo')]);
  const profiles = distinct([...coverage.map(c => c.profile), ...findings.map(f => f.profile)]);
  const heuristics = distinct(findings.map(f => f.heuristic)).sort((a, b) => a - b);
  const lanes = LANE_DISPLAY.map(l => `<button type="button" class="lane-chip lane-${l}" data-lane="${l}" aria-pressed="false"><b>${findings.filter(f => f.lane === l).length}</b> ${escapeHTML(LANE_LABELS[l])}</button>`).join('');
  const client = result.clientProfile ? escapeHTML(result.clientProfile.nome ?? result.clientProfile.name ?? '') : '';
  const screens = new Set(coverage.map(c => c.screen)).size;
  const when = escapeHTML(new Date(result.generatedAt).toLocaleString('pt-BR', {timeZone: 'America/Sao_Paulo'}));
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Avaliação de interfaces — ${escapeHTML(result.designSystem?.name)}</title>
<style>${CSS}</style></head><body><a href="#stage" class="skip">Ir para a captura</a>
<header class="top"><p class="eyebrow">Avaliação heurística de usabilidade</p><h1>${escapeHTML(result.designSystem?.name)}${client ? ' · ' + client : ''}</h1>
<p>${plural(screens, 'tela ou jornada', 'telas e jornadas')} · ${plural(modules.length, 'módulo', 'módulos')} · ${plural(profiles.length, 'perfil', 'perfis')} · ${plural(findings.length, 'achado', 'achados')} · ${when}</p>
<p>Resultados restritos aos cenários executados. A avaliação é heurística e não verifica acessibilidade WCAG. Severidade heurística é previsão do avaliador.</p></header>
<div class="bar"><form class="filters" role="search" aria-label="Filtros dos achados" onsubmit="return false">
<label>Heurística<select id="f-heuristic">${options(heuristics.map(n => [String(n), 'H' + n + ' · ' + LABELS.heuristicShort[n]]), 'Todas')}</select></label>
<label>Perfil<select id="f-profile">${options(profiles.map(p => [p, p]), 'Todos')}</select></label>
<label>Módulo<select id="f-module">${options([...modules.map(m => [m, m]), ...(findings.some(f => !f.screen) ? [[CODE_ENTRY, 'Achados de código']] : [])], 'Todos')}</select></label>
<label>Severidade<select id="f-severity"><option value="">Todas</option><optgroup label="Heurística (previsão)">${Object.entries(LABELS.usabilitySeverity).map(([v, l]) => `<option value="h:${v}">${l}</option>`).join('')}</optgroup><optgroup label="Verificação automática">${Object.entries(LABELS.severity).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</optgroup></select></label>
<label>Evidência<select id="f-status">${options(FILTER_STATUS, 'Todas')}</select></label></form>
<div class="lanes" role="group" aria-label="Filtrar por fila de esforço">${lanes}</div></div>
<main><div class="workspace">
<nav class="tree" aria-label="Módulos e telas"><h2>Módulos e telas</h2><ul id="tree-list"></ul></nav>
<section class="stage" id="stage" tabindex="-1" aria-labelledby="crumb"><p class="crumb" id="crumb"></p><div id="stage-body"></div></section>
<aside class="panel" id="panel" tabindex="0" aria-label="Achado selecionado"><h2>Achado</h2><div id="panel-body"></div></aside></div>
<section class="section" aria-labelledby="h-consistency"><h2 id="h-consistency">Inconsistências medidas</h2><p>Elementos equivalentes com estilos computados diferentes entre telas, com as variantes lado a lado.</p><div id="consistency-body"></div></section>
<section class="section" aria-labelledby="h-messages"><h2 id="h-messages">Mensagens exibidas</h2><p>Mensagens de erro, aviso, sucesso, confirmação, estado vazio e carregamento encontradas nos estados coletados, com as diretrizes do Nielsen Norman Group citadas pelos achados.</p><div id="messages-body"></div></section>
<section class="section" aria-labelledby="h-ds"><h2 id="h-ds">Crítica ao design system</h2><div id="ds-body"></div></section>
<section class="section" aria-labelledby="h-coverage"><h2 id="h-coverage">Cobertura por tela, perfil e viewport</h2><p>Falha de execução não equivale a aprovação.</p><div class="table-wrap" role="region" aria-label="Tabela de cobertura" tabindex="0"><table><thead><tr><th scope="col">Módulo</th><th scope="col">Tela ou jornada</th><th scope="col">Perfil</th><th scope="col">Viewport</th><th scope="col">Estado ou passo</th><th scope="col">Execução</th><th scope="col">Observação</th></tr></thead><tbody id="coverage-body"></tbody></table></div></section>
<section class="section" aria-labelledby="h-limits"><h2 id="h-limits">Limitações e avisos</h2><ul id="limits"></ul></section></main>
<footer>Relatório local, sem serviços externos. Arquivos associados: audit.json, findings.csv e summary.md. A fila de esforço descreve o tipo de trabalho, a severidade descreve o problema.</footer>
<script id="audit-data" type="application/json">${safeJSON(embeddable(result))}</script><script id="image-data" type="application/json">${safeJSON(images)}</script><script id="size-data" type="application/json">${safeJSON(sizes)}</script><script id="label-data" type="application/json">${safeJSON(LABELS)}</script><script>${CLIENT.replaceAll('</script', '<\\/script')}</script></body></html>`;
}
