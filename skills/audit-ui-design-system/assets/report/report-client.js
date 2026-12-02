(() => {
const read = id => JSON.parse(document.getElementById(id).textContent);
const report = read('audit-data'); const images = read('image-data'); const sizes = read('size-data');
const LANES = ['user-validation', 'untraced', 'simple', 'design-decision'];
const L = read('label-data');
const LANE = L.lane; const HEUR = L.heuristic; const HSHORT = L.heuristicShort; const hTag = f => f.heuristic ? 'H' + f.heuristic + ' · ' + (HSHORT[f.heuristic] || '') : null; const SEV = L.severity; const EVID = L.status; const RUN = L.run; const KIND = L.kind; const LEVEL = L.level; const SCOPE = L.scope;
const MKIND = L.messageKind || {}; const MPRES = L.messagePresentation || {}; const MGUIDE = L.messageGuideline || {};
const USEV = Object.fromEntries(Object.entries(L.usabilitySeverity).map(([k, v]) => [k, v.toLowerCase()]));
const CODE = '__codigo__'; const NONE = 'Sem módulo';
const $ = id => document.getElementById(id);
function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) if (c !== undefined && c !== null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
const pretty = v => v === undefined || v === null || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v);
const findings = report.findings || []; const coverage = report.coverage || [];
const moduleOf = new Map(coverage.map(c => [c.screen, c.module || NONE]));
const findingModule = f => f.screen ? moduleOf.get(f.screen) || f.module || NONE : CODE;
// Entradas da árvore: telas e jornadas da cobertura, mais telas citadas só por achados
const entries = new Map();
for (const c of coverage) if (!entries.has(c.screen)) entries.set(c.screen, {id: c.screen, kind: c.kind || 'screen', module: c.module || NONE, title: c.title || c.screen});
for (const f of findings) if (f.screen && !entries.has(f.screen)) entries.set(f.screen, {id: f.screen, kind: 'screen', module: f.module || NONE, title: f.screen});
// Combinações de vista (perfil, viewport, estado ou passo) com a captura correspondente
const views = new Map();
for (const c of coverage) {
  const list = views.get(c.screen) || []; views.set(c.screen, list);
  if (c.kind === 'journey') for (const s of c.steps || []) list.push({profile: c.profile, viewport: c.viewport, state: s.capture, screenshot: s.screenshot, pageHeight: s.pageHeight, status: s.status});
  else list.push({profile: c.profile, viewport: c.viewport, state: c.state, screenshot: c.screenshot, pageHeight: c.pageHeight, status: c.status});
}
const state = {entry: null, profile: null, viewport: null, step: null, lane: null, selected: null};
const filters = ['f-heuristic', 'f-profile', 'f-module', 'f-severity', 'f-status'];
function passes(f) {
  const v = Object.fromEntries(filters.map(id => [id, $(id).value]));
  return (!state.lane || f.lane === state.lane) && (!v['f-heuristic'] || String(f.heuristic ?? '') === v['f-heuristic']) && (!v['f-profile'] || f.profile === v['f-profile'])
    && (!v['f-module'] || findingModule(f) === v['f-module']) && (!v['f-severity'] || (f.usabilitySeverity ? 'h:' + f.usabilitySeverity : f.severity) === v['f-severity']) && (!v['f-status'] || f.status === v['f-status']);
}
const inView = f => state.entry === CODE ? !f.screen : f.screen === state.entry && ['profile', 'viewport'].every(k => !f[k] || f[k] === state[k]) && (!f.state || f.state === state.step);
const currentView = () => (views.get(state.entry) || []).find(v => v.profile === state.profile && v.viewport === state.viewport && v.state === state.step);
// Posição: região em pixels da captura, senão caixa do elemento. Caixa inteiramente fora da imagem é descartada.
function position(f, size) {
  const r = f.region && !f.region.selector ? f.region : f.box;
  if (!r || !size || !size.width || !size.height) return null;
  if (r.x + r.width <= 0 || r.y + r.height <= 0 || r.x >= size.width || r.y >= size.height) return null;
  const pct = (v, total) => Math.round(Math.max(0, Math.min(100, 100 * v / total)) * 100) / 100 + '%';
  return {left: pct(r.x, size.width), top: pct(r.y, size.height), width: pct(Math.min(r.width, size.width - Math.max(0, r.x)), size.width), height: pct(Math.min(r.height, size.height - Math.max(0, r.y)), size.height), y: r.y, x: r.x};
}
function imageSize(view, img) {
  if (view && sizes[view.screenshot]) return sizes[view.screenshot];
  if (img && img.complete && img.naturalWidth) return {width: img.naturalWidth, height: img.naturalHeight};
  return null;
}
// Numeração estável por vista: posicionados de cima para baixo, depois os sem posição
function numbered() {
  const view = currentView(); const size = imageSize(view, $('shot'));
  const list = findings.filter(inView).map(f => ({f, pos: view && view.screenshot ? position(f, size) : null}));
  list.sort((a, b) => (a.pos ? 0 : 1) - (b.pos ? 0 : 1) || (a.pos && b.pos ? a.pos.y - b.pos.y || a.pos.x - b.pos.x : 0) || LANES.indexOf(a.f.lane) - LANES.indexOf(b.f.lane));
  return list.map((item, i) => ({...item, n: i + 1}));
}
function otherScreens(f) {
  const ids = new Set((report.groups || []).filter(g => (g.findings || []).includes(f.id)).flatMap(g => g.findings));
  const screens = new Map();
  for (const o of findings) if (ids.has(o.id) && o.screen && o.screen !== f.screen && !screens.has(o.screen)) screens.set(o.screen, o);
  for (const s of f.affectedScreens || []) if (s !== f.screen && !screens.has(s)) screens.set(s, findings.find(o => o.screen === s && o.consistencyGroup === f.consistencyGroup) || null);
  return screens;
}
function renderTree() {
  const visible = findings.filter(passes); const count = pred => visible.filter(pred).length;
  const modules = [...new Set([...entries.values()].map(e => e.module))]; const mod = $('f-module').value;
  const nav = $('tree-list'); nav.replaceChildren();
  for (const m of modules) {
    if (mod && mod !== m) continue;
    const items = [...entries.values()].filter(e => e.module === m);
    nav.append(h('li', {'data-module': m}, h('span', {class: 'module-name'}, m, h('span', {class: 'count', text: '(' + count(f => findingModule(f) === m) + ')'})),
      h('ul', {}, items.map(e => h('li', {}, h('button', {type: 'button', 'aria-current': state.entry === e.id ? 'true' : null, onclick: () => select(e.id)},
        h('span', {}, e.title, e.kind === 'journey' ? h('span', {class: 'kind', text: 'Jornada'}) : null), h('span', {class: 'count', text: count(f => f.screen === e.id)})))))));
  }
  if (findings.some(f => !f.screen) && (!mod || mod === CODE))
    nav.append(h('li', {}, h('button', {type: 'button', 'aria-current': state.entry === CODE ? 'true' : null, onclick: () => select(CODE)},
      h('span', {class: 'module-name-inline', text: 'Achados de código'}), h('span', {class: 'count', text: count(f => !f.screen)}))));
}
function select(entry, focusFinding) {
  state.entry = entry; state.selected = null;
  const list = views.get(entry) || [];
  const keep = list.find(v => v.profile === state.profile && v.viewport === state.viewport) || list.find(v => v.screenshot) || list[0];
  if (keep) Object.assign(state, {profile: keep.profile, viewport: keep.viewport, step: keep.state}); else Object.assign(state, {profile: null, viewport: null, step: null});
  if (focusFinding) { for (const k of ['profile', 'viewport']) if (focusFinding[k]) state[k] = focusFinding[k]; if (focusFinding.state) state.step = focusFinding.state; state.selected = focusFinding.id; }
  render();
}
function option(value, label, current) { return h('option', {value, selected: value === current ? true : null, text: label}); }
function viewSelect(id, label, values, current, onchange) {
  return h('label', {}, label, h('select', {id, onchange: e => onchange(e.target.value)}, values.map(v => option(v.value, v.label, current))));
}
function renderStage() {
  const stage = $('stage-body'); stage.replaceChildren(); const crumb = $('crumb');
  if (state.entry === CODE) {
    crumb.textContent = 'Achados de código · sem captura associada';
    stage.append(h('p', {class: 'empty', text: 'Achados identificados apenas na análise do código ou do catálogo, sem tela capturada.'}));
  } else if (!state.entry) { crumb.textContent = 'Nenhuma tela avaliada'; stage.append(h('p', {class: 'empty', text: 'A cobertura não registra telas.'})); return; }
  else {
    const entry = entries.get(state.entry); const list = views.get(state.entry) || [];
    crumb.textContent = entry.module + ' › ' + entry.title + (state.profile ? ' · perfil ' + state.profile : '') + (state.viewport ? ' · ' + state.viewport.replace('x', '×') : '');
    const uniq = key => [...new Set(list.map(v => v[key]))];
    const controls = h('div', {class: 'view'});
    if (uniq('profile').length) controls.append(viewSelect('profile', 'Perfil', uniq('profile').map(v => ({value: v, label: v})), state.profile, v => { state.profile = v; fixStep(); render(); }));
    if (uniq('viewport').length) controls.append(viewSelect('viewport', 'Viewport', uniq('viewport').map(v => ({value: v, label: v.replace('x', '×')})), state.viewport, v => { state.viewport = v; fixStep(); render(); }));
    const steps = list.filter(v => v.profile === state.profile && v.viewport === state.viewport);
    if (steps.length) controls.append(viewSelect('step', entry.kind === 'journey' ? 'Passo' : 'Estado', steps.map((v, i) => ({value: v.state, label: (entry.kind === 'journey' ? (i + 1) + '. ' : '') + v.state + (v.status === 'failed' ? ' (falhou)' : '')})), state.step, v => { state.step = v; state.selected = null; render(); }));
    stage.append(controls);
    const view = currentView(); const src = view && view.screenshot ? images[view.screenshot] : null;
    if (src) {
      const known = sizes[view.screenshot];
      const img = h('img', {id: 'shot', src, width: known ? known.width : null, height: known ? known.height : null, alt: 'Captura de ' + entry.title + ', perfil ' + state.profile + ', ' + state.viewport + ', ' + (entry.kind === 'journey' ? 'passo ' : 'estado ') + state.step + '. Os marcadores numerados indicam os achados.'});
      const shot = h('div', {class: 'shot', id: 'shot-box'}, img);
      stage.append(h('div', {class: 'shot-scroll', role: 'region', 'aria-label': 'Captura da tela com marcadores', tabindex: '0'}, shot));
      if (!sizes[view.screenshot] && !img.complete) img.addEventListener('load', () => { renderMarkers(); renderList(); }, {once: true});
    } else stage.append(h('p', {class: 'empty', text: view && view.status === 'failed' ? 'A captura falhou nesta combinação. Consulte a cobertura.' : 'Captura indisponível para esta combinação.'}));
  }
  stage.append(h('h2', {id: 'list-title', text: 'Achados nesta vista'}), h('ol', {class: 'list', id: 'finding-list', 'aria-labelledby': 'list-title'}));
  renderMarkers(); renderList();
}
function fixStep() {
  const steps = (views.get(state.entry) || []).filter(v => v.profile === state.profile && v.viewport === state.viewport);
  if (!steps.some(v => v.state === state.step)) state.step = steps[0] ? steps[0].state : null; state.selected = null;
}
function renderMarkers() {
  const box = $('shot-box'); if (!box) return; box.querySelectorAll('.marker,.area').forEach(m => m.remove());
  for (const {f, pos, n} of numbered()) {
    if (!pos || !passes(f)) continue;
    if (state.selected === f.id) box.append(h('span', {class: 'area', style: `left:${pos.left};top:${pos.top};width:${pos.width};height:${pos.height}`}));
    const m = h('button', {type: 'button', class: 'marker lane-' + f.lane, 'aria-label': 'Achado ' + n + ': ' + f.title + ' — ' + (LANE[f.lane] || f.lane), title: 'Achado ' + n + ': ' + f.title + ' — ' + (LANE[f.lane] || f.lane), 'aria-pressed': state.selected === f.id ? 'true' : 'false', 'data-id': f.id, text: n,
      onclick: () => choose(f.id)});
    m.style.left = pos.left; m.style.top = pos.top; box.append(m);
  }
  // Marcadores próximos ficam lado a lado, sem um cobrir o outro
  // Distância calculada pelas posições em porcentagem e pela proporção da imagem, sem depender do layout já pronto
  const size = imageSize(currentView(), $('shot')); const width = box.clientWidth || 1000;
  const height = size && size.width ? width * size.height / size.width : width;
  const placed = [];
  for (const m of box.querySelectorAll('.marker')) {
    const x = parseFloat(m.style.left) * width / 100; const y = parseFloat(m.style.top) * height / 100; let shift = 0;
    while (shift < 640 && placed.some(p => Math.abs(p.x - x - shift) < 31 && Math.abs(p.y - y) < 31)) shift += 32;
    if (shift) m.style.left = `calc(${m.style.left} + ${shift}px)`;
    placed.push({x: x + shift, y});
  }
}
function renderList() {
  const ol = $('finding-list'); if (!ol) return; ol.replaceChildren();
  const items = numbered().filter(i => passes(i.f));
  if (!items.length) ol.append(h('li', {class: 'empty', text: 'Nenhum achado nesta vista com os filtros atuais.'}));
  for (const {f, pos, n} of items) ol.append(h('li', {}, h('button', {type: 'button', 'aria-pressed': state.selected === f.id ? 'true' : 'false', onclick: () => choose(f.id)},
    h('span', {class: 'num', text: n + '.'}), h('span', {class: 'tag lane-' + f.lane, text: LANE[f.lane] || f.lane}), f.heuristic ? h('span', {class: 'tag', text: hTag(f)}) : null, h('span', {}, f.title, pos || state.entry === CODE ? '' : ' (sem posição na captura)'))));
}
function choose(id) {
  state.selected = id; renderMarkers(); renderList(); renderPanel();
  const marker = document.querySelector('.marker[data-id="' + CSS.escape(id) + '"]'); if (marker) marker.scrollIntoView({block: 'nearest', inline: 'nearest'});
}
function chain(f) {
  const dl = h('dl', {class: 'chain'}); const row = (label, value) => dl.append(h('dt', {text: label}), h('dd', {}, value));
  if (f.category === 'usability') {
    row('Observado', f.observed); row('Interpretação', f.interpretation);
    row('Heurística', (f.heuristic ? 'H' + f.heuristic + ' · ' + (HEUR[f.heuristic] || '') + '. ' : '') + (f.heuristicRationale || ''));
    row('Outras explicações', h('ul', {}, (f.alternatives || []).map(a => h('li', {text: a}))));
    row('Proposta', f.proposal); row('Como validar', f.validation); row('Para aprender', f.learning);
    guidelines(f, row);
  } else {
    row('Observado', h('pre', {class: 'code', text: pretty(f.actual)})); row('Esperado', h('pre', {class: 'code', text: pretty(f.expected)}));
    row('Impacto', f.impact || 'Consultar a regra e a evidência.'); row('Proposta', f.recommendation || '—');
    if (f.change) row('Alcance da mudança', [f.change.scope ? 'Escopo: ' + (SCOPE[f.change.scope] || f.change.scope) + '. ' : '', 'Confiança ' + (LEVEL[f.change.confidence] || f.change.confidence || '—') + '. ', f.change.note || '']);
    guidelines(f, row);
    if (f.rule) row('Regra', h('code', {text: f.rule}));
  }
  return dl;
}
function guidelines(f, row) {
  if (f.messageKind) row('Tipo de mensagem', (MKIND[f.messageKind] || f.messageKind) + (f.messagePresentation ? ', ' + (MPRES[f.messagePresentation] || f.messagePresentation) : ''));
  if ((f.messageGuidelines || []).length) row('Diretrizes de mensagem', h('ul', {}, f.messageGuidelines.map(id => { const g = MGUIDE[id] || {}; return h('li', {}, h('b', {text: id}), ' ', g.text || '', g.source ? h('span', {class: 'meta', text: ' (' + g.source + ')'}) : null); })));
}
function renderPanel() {
  const panel = $('panel-body'); panel.replaceChildren();
  const f = findings.find(x => x.id === state.selected);
  if (!f) { panel.append(h('p', {class: 'empty', text: 'Selecione um marcador ou um item da lista para ver o achado.'})); return; }
  const n = (numbered().find(i => i.f.id === f.id) || {}).n; const others = otherScreens(f);
  const kinds = (f.change && f.change.types || []).map(t => KIND[t] || t);
  panel.append(h('div', {class: 'tags'}, h('span', {class: 'tag lane-' + f.lane, text: LANE[f.lane] || f.lane}), f.heuristic ? h('span', {class: 'tag', text: hTag(f)}) : null, kinds.length ? h('span', {class: 'tag', text: 'Natureza: ' + kinds.join(' + ')}) : null,
    h('span', {class: 'tag', text: (others.size + (f.screen ? 1 : 0)) + (others.size + (f.screen ? 1 : 0) === 1 ? ' tela' : ' telas')})));
  panel.append(h('h3', {id: 'panel-title', text: (n ? n + ' · ' : '') + f.title}));
  const sev = f.usabilitySeverity ? 'severidade ' + (USEV[f.usabilitySeverity] || f.usabilitySeverity) + ' (previsão do avaliador)' : 'severidade ' + (SEV[f.severity] || f.severity || '—').toLowerCase();
  panel.append(h('p', {class: 'meta', text: [f.heuristic ? 'Heurística H' + f.heuristic + ' · ' + (HEUR[f.heuristic] || '') : null, sev, 'evidência: ' + (EVID[f.status] || f.status).toLowerCase()].filter(Boolean).join(' · ')}));
  panel.append(chain(f));
  panel.append(h('dl', {class: 'chain'}, h('dt', {text: 'Arquivo e linha'}), h('dd', {}, f.sourceLocation ? h('code', {text: f.sourceLocation}) : 'Não localizado no código', f.locationNote ? h('span', {}, ' ', f.locationNote) : null),
    f.selector ? [h('dt', {text: 'Seletor'}), h('dd', {}, h('code', {text: f.selector}))] : null));
  if (others.size) {
    const label = others.size === 1 ? 'Ver a outra tela com o mesmo problema' : 'Ver as outras ' + others.size + ' telas com o mesmo problema';
    const list = h('ul', {class: 'others hidden', id: 'others-list'}, [...others].map(([screen, o]) => h('li', {}, h('button', {type: 'button', class: 'link', onclick: () => { select(screen, o || undefined); }, text: (entries.get(screen) || {title: screen}).title}))));
    const toggle = h('button', {type: 'button', class: 'link', 'aria-expanded': 'false', 'aria-controls': 'others-list', text: label + ' ›',
      onclick: () => { const open = toggle.getAttribute('aria-expanded') !== 'true'; toggle.setAttribute('aria-expanded', String(open)); list.classList.toggle('hidden', !open); }});
    panel.append(toggle, list);
  }
  panel.append(h('p', {class: 'meta', text: 'Identificador ' + f.id + (f.state ? ' · estado ' + f.state : '') + (f.profile ? ' · perfil ' + f.profile : '')}));
}
function render() { renderTree(); renderStage(); renderPanel(); }
function renderMessages() {
  const body = $('messages-body'); const rows = [];
  for (const c of coverage) {
    const caps = c.kind === 'journey' ? (c.steps || []).map(s => ({state: s.capture, list: s.messageList})) : [{state: c.state, list: c.messageList}];
    for (const cap of caps) {
      for (const m of (cap.list || {}).items || []) rows.push([(c.title || c.screen), cap.state, c.profile, MKIND[m.kind] || m.kind, MPRES[m.presentation] || m.presentation, m.masked ? '[mascarado]' : m.text || '—', m.field ? (m.field.name || m.field.selector) : '—']);
      for (const f of (cap.list || {}).invalidFields || []) if (!f.hasMessage) rows.push([(c.title || c.screen), cap.state, c.profile, 'Campo com erro sem texto', '—', '—', f.name || f.selector]);
    }
  }
  if (!rows.length) body.append(h('p', {text: 'Nenhuma mensagem exibida nos estados coletados. Estados de erro, sucesso e vazio só são avaliados quando declarados no targets.json.'}));
  else body.append(h('div', {class: 'table-wrap', role: 'region', 'aria-label': 'Tabela de mensagens', tabindex: '0'}, h('table', {},
    h('thead', {}, h('tr', {}, ['Tela ou jornada', 'Estado ou passo', 'Perfil', 'Tipo', 'Apresentação', 'Texto', 'Campo'].map(t => h('th', {scope: 'col', text: t})))),
    h('tbody', {}, rows.map(r => h('tr', {}, r.map(v => h('td', {text: v ?? '—'}))))))));
  const r = report.messageRubric;
  if (!r || !(r.items || []).length) return;
  const ids = Object.keys(r.byGuideline || {}); const cell = v => v === null || v === undefined ? 'n/a' : String(v).replace('.', ',');
  body.append(h('h3', {text: 'Rubrica de mensagens de erro'}), h('p', {text: 'Média geral ' + cell(r.average) + ', conceito ' + r.grade + '. Nota 4 é excelente e 1 é ruim, nas 12 diretrizes do Nielsen Norman Group. As notas são julgamento do avaliador.'}),
    h('div', {class: 'table-wrap', role: 'region', 'aria-label': 'Rubrica de mensagens', tabindex: '0'}, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {scope: 'col', text: 'Mensagem'}), ids.map(id => h('th', {scope: 'col', title: (MGUIDE[id] || {}).text || id, text: id})), h('th', {scope: 'col', text: 'Média'}), h('th', {scope: 'col', text: 'Conceito'}))),
      h('tbody', {}, r.items.map(i => h('tr', {}, h('td', {text: (i.screen + '/' + i.state + ': ' + (i.text || i.messageId)).slice(0, 90)}), ids.map(id => h('td', {title: (i.comments || {})[id] || '', text: cell(i.scores[id])})), h('td', {text: cell(i.average)}), h('td', {text: i.grade}))),
        h('tr', {}, h('th', {scope: 'row', text: 'Média por diretriz'}), ids.map(id => h('td', {text: cell(r.byGuideline[id])})), h('td', {text: cell(r.average)}), h('td', {text: r.grade}))))));
}
function renderSections() {
  const groups = ((report.consistency || {}).groups || []).filter(g => (g.variants || []).length > 1);
  const cons = $('consistency-body');
  if (!groups.length) cons.append(h('p', {text: 'Nenhum grupo com mais de uma variante medida nesta execução.'}));
  for (const g of groups) {
    cons.append(h('h3', {text: g.key + ' · ' + g.viewport}));
    cons.append(h('div', {class: 'variants'}, g.variants.map((v, i) => {
      const swatch = color => { const s = h('span', {class: 'swatch', 'aria-hidden': 'true'}); s.style.background = color; return s; };
      const styles = v.styles || {};
      return h('div', {class: 'variant'}, h('h4', {text: 'Variante ' + (i + 1) + (v.signature === g.dominant ? ' · dominante' : '')}),
        ['background-color', 'color', 'border-color'].filter(p => styles[p]).map(p => h('div', {class: 'sample'}, swatch(styles[p]), h('span', {}, p === 'color' ? 'Texto ' : p === 'background-color' ? 'Fundo ' : 'Borda ', h('code', {text: styles[p]})))),
        h('dl', {}, Object.entries(styles).filter(([p]) => !p.endsWith('color')).map(([p, val]) => [h('dt', {text: p}), h('dd', {text: val || '—'})]),
          h('dt', {text: 'Token'}), h('dd', {text: v.tokenMatch || 'sem token correspondente'}), h('dt', {text: 'Ocorrências'}), h('dd', {text: v.count}),
          h('dt', {text: 'Telas'}), h('dd', {text: (v.screens || []).map(s => (entries.get(s) || {title: s}).title).join(', ')})));
    })));
  }
  renderMessages();
  const ds = $('ds-body'); const review = report.designSystemReview || [];
  ds.append(review.length ? h('ul', {}, review.map(r => h('li', {}, h('span', {class: 'tag', text: EVID[r.status] || r.status || '—'}), ' ', r.component ? r.component + ' · ' : '', r.title)))
    : h('p', {text: 'Sem crítica adicional sustentada pelos dados desta execução. Isso não comprova completude nem qualidade do design system.'}));
  const rows = [];
  for (const c of coverage) {
    const base = [c.module || NONE, (c.title || c.screen) + (c.kind === 'journey' ? ' (jornada)' : ''), c.profile, c.viewport];
    if (c.kind === 'journey' && (c.steps || []).length) for (const s of c.steps) rows.push([...base, s.capture, RUN[s.status] || s.status, c.error || '—']);
    else rows.push([...base, c.state, RUN[c.status] || c.status, c.error || '—']);
  }
  $('coverage-body').append(...rows.map(r => h('tr', {}, r.map(v => h('td', {text: v ?? '—'})))));
  $('limits').append(...[...(report.warnings || []), ...(report.limitations || [])].map(l => h('li', {text: l})));
}
for (const id of filters) $(id).addEventListener('change', () => { if (state.selected && !passes(findings.find(f => f.id === state.selected))) state.selected = null; render(); });
for (const chip of document.querySelectorAll('.lane-chip')) chip.addEventListener('click', () => {
  state.lane = state.lane === chip.dataset.lane ? null : chip.dataset.lane;
  for (const c of document.querySelectorAll('.lane-chip')) c.setAttribute('aria-pressed', String(c.dataset.lane === state.lane));
  if (state.selected && !passes(findings.find(f => f.id === state.selected))) state.selected = null; render();
});
window.addEventListener('resize', () => renderMarkers());
renderSections();
const first = [...entries.values()].find(e => findings.some(f => f.screen === e.id)) || [...entries.values()][0];
select(first ? first.id : findings.length ? CODE : null);
})();
