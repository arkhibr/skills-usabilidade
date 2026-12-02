import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {extractCssTokens} from './tokens.mjs';

// Viewport contratual usada quando o targets.json não declara viewports.
export const DEFAULT_VIEWPORTS = [{width: 1366, height: 768}];
export const skillRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function assertOutsideSkill(file, label) {
  const target = path.resolve(file);
  for (const root of new Set([skillRoot, fs.realpathSync(skillRoot)])) {
    const rel = path.relative(root, target);
    assert(rel.startsWith('..') || path.isAbsolute(rel), `${label} deve ficar fora da pasta da skill: ${target}`);
  }
}
// Sessão gravada nunca fica dentro da pasta de resultados, que é copiada e entregue.
const realish = file => { let dir = path.resolve(file); const rest = []; while (!fs.existsSync(dir) && path.dirname(dir) !== dir) { rest.unshift(path.basename(dir)); dir = path.dirname(dir); } return path.join(fs.realpathSync(dir), ...rest); };
export function assertStatesOutsideOutput(config, baseDir, out) {
  const inside = file => { const rel = path.relative(realish(out), realish(path.resolve(baseDir, file))); return !rel.startsWith('..') && !path.isAbsolute(rel); };
  for (const p of config.profiles ?? []) assert(!p.storageState || !inside(p.storageState), `storageState do perfil ${p.id} não pode ficar dentro da pasta de resultados (--output).`);
  assert(!config.storageState || !inside(config.storageState), 'storageState não pode ficar dentro da pasta de resultados (--output).');
}
export const ANONYMOUS = 'anonimo';
export const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
export const readJSON = file => JSON.parse(fs.readFileSync(file, 'utf8'));
export const writeJSON = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
export function assert(condition, message) { if (!condition) throw new Error(message); }
export function safeURL(input) {
  const url = new URL(input);
  assert(['http:', 'https:'].includes(url.protocol), 'Use URL HTTP(S). Sirva arquivos HTML em localhost.');
  assert(!url.username && !url.password, 'Não inclua credenciais na URL.');
  return url.href;
}
export function publicURL(input) {
  const url = new URL(input); url.search = ''; url.hash = ''; return url.href;
}
export function validateDS(ds) {
  assert(ds?.schemaVersion === '1.0', 'Design system: schemaVersion deve ser 1.0.');
  assert(typeof ds.name === 'string' && ds.name.length > 0, 'Design system sem nome.');
  assert(Array.isArray(ds.sources) && ds.sources.length > 0, 'Informe as fontes nativas do design system.');
  assert(ds.sources.every(s => s.id && s.location && s.revision), 'Cada fonte exige id, location e revision (ou unknown).');
  const ids = new Set(ds.sources.map(s => s.id));
  const reference = ref => assert(ref?.source && ids.has(ref.source) && ref.pointer,
    'Cada contrato deve referenciar source e pointer de uma fonte nativa.');
  const components = ds.components ?? [];
  assert(Array.isArray(components), 'components deve ser uma lista.');
  assert(new Set(components.map(c => c.id)).size === components.length, 'IDs de componentes duplicados.');
  for (const c of components) {
    assert(c.id && c.name, 'Componente exige id e name.'); reference(c.reference);
    for (const prop of Object.values(c.props ?? {})) {
      assert(Array.isArray(prop.allowed), 'Contrato de prop exige allowed.'); reference(prop.reference);
    }
    for (const rule of c.contracts ?? []) {
      assert(rule.id && ['attribute', 'style', 'count'].includes(rule.type), 'Contrato não suportado.');
      assert(rule.type === 'count' || (rule.property && 'expected' in rule), 'Contrato exige property e expected.');
      assert(rule.type !== 'count' || Number.isInteger(rule.min) || Number.isInteger(rule.max), 'count exige min/max.');
      assert(rule.type !== 'style' || typeof rule.expected === 'string', 'Contrato style exige expected textual.');
      assert(rule.match === undefined || (rule.type === 'attribute' && ['exact', 'includesToken'].includes(rule.match)), 'Contrato: match deve ser exact ou includesToken, e só vale para attribute.');
      reference(rule.reference);
    }
  }
  for (const rule of ds.nativeElements ?? []) {
    assert(rule.selector && components.some(c => c.id === rule.replacement), 'Elemento nativo exige selector e replacement cadastrado.');
    reference(rule.reference);
  }
  const presenceRules = ds.presenceRules ?? [];
  assert(Array.isArray(presenceRules), 'presenceRules deve ser uma lista.');
  for (const rule of presenceRules) assert(['id', 'role', 'scopeSelector', 'requiredSelector'].every(k => typeof rule?.[k] === 'string' && rule[k]), 'presenceRules: cada regra exige id, role, scopeSelector e requiredSelector.');
  assert(new Set(presenceRules.map(r => r.id)).size === presenceRules.length, 'presenceRules: IDs duplicados.');
  for (const rule of presenceRules) reference(rule.reference);
  if (ds.tokenPolicy) { reference(ds.tokenPolicy.reference); assert(Array.isArray(ds.tokenPolicy.properties), 'tokenPolicy exige properties.'); }
  assert(ds.tokenRoots === undefined || (Array.isArray(ds.tokenRoots) && ds.tokenRoots.every(r => typeof r === 'string' && r)), 'tokenRoots deve ser uma lista de caminhos.');
  for (const t of ds.tokens ?? []) {
    assert(t.origin === undefined || ['code', 'documentation'].includes(t.origin), 'Token: origin deve ser code ou documentation.');
    assert(t.reviewed === undefined || typeof t.reviewed === 'boolean', 'Token: reviewed deve ser booleano.');
  }
  return {...ds, components, presenceRules, catalogComplete: ds.catalogComplete === true};
}
const STEP_ACTIONS = ['click', 'fill', 'press', 'check', 'uncheck', 'selectOption', 'hover', 'waitFor', 'expectAttribute', 'expectFocused', 'expectVisible', 'expectHidden', 'expectCount'];
function validateSteps(steps) {
  for (const step of steps ?? []) {
    assert(STEP_ACTIONS.includes(step.action), 'Ação não suportada: ' + step.action);
    assert(typeof step.selector === 'string', 'Ação exige selector.');
    assert(step.confirmed === undefined || typeof step.confirmed === 'boolean', 'Passo: confirmed deve ser booleano.');
    assert(step.capture === undefined || (typeof step.capture === 'string' && step.capture), 'Passo: capture deve ser texto não vazio.');
    assert(step.writes === undefined || typeof step.writes === 'boolean', 'Passo: writes deve ser booleano.');
  }
}
function validateProfileList(owner, list, declared) {
  if (list === undefined) return;
  assert(Array.isArray(list) && list.length > 0 && list.every(id => typeof id === 'string' && id), `${owner}: profiles deve ser uma lista não vazia de ids.`);
  assert(new Set(list).size === list.length, `${owner}: profiles contém ids duplicados.`);
  for (const id of list) assert(declared.has(id), `${owner}: perfil não declarado em profiles: ${id}`);
}
function validateLabels(owner, item) {
  for (const key of ['module', 'title']) assert(item[key] === undefined || (typeof item[key] === 'string' && item[key]), `${owner}: ${key} deve ser texto não vazio.`);
}
function validateExpectedURL(label, expectedURL) {
  if (expectedURL === undefined) return;
  try { safeURL(expectedURL); } catch { assert(false, `${label}: expectedURL deve ser a URL absoluta esperada depois dos redirecionamentos, não uma expressão regular.`); }
}
export function validateTargets(config, baseDir = process.cwd()) {
  assert(config && (config.screens === undefined || Array.isArray(config.screens)) && (config.journeys === undefined || Array.isArray(config.journeys)) && ((config.screens?.length ?? 0) + (config.journeys?.length ?? 0)) > 0, 'Informe screens não vazia.');
  config.screens ??= [];
  const profiles = config.profiles ?? [];
  assert(Array.isArray(profiles), 'profiles deve ser uma lista.');
  assert(profiles.every(p => typeof p.id === 'string' && p.id), 'Cada perfil exige id.');
  assert(new Set(profiles.map(p => p.id)).size === profiles.length, 'IDs de perfis duplicados.');
  for (const profile of profiles) {
    if (profile.storageState) assertOutsideSkill(path.resolve(baseDir, profile.storageState), `storageState do perfil ${profile.id}`);
    if (profile.login) {
      assert(profile.login.url && profile.login.successURL, `Perfil ${profile.id}: login exige url e successURL.`);
      safeURL(profile.login.url); validateSteps(profile.login.steps);
    }
  }
  if (config.storageState) assertOutsideSkill(path.resolve(baseDir, config.storageState), 'storageState');
  if (config.loginURLPattern !== undefined) { try {new RegExp(config.loginURLPattern);} catch {assert(false, 'loginURLPattern não é expressão regular válida.');} }
  const declared = new Set([ANONYMOUS, ...profiles.map(p => p.id)]);
  assert(new Set(config.screens.map(s => s.id)).size === config.screens.length, 'IDs de telas duplicados.');
  for (const screen of config.screens) {
    assert(typeof screen.id === 'string' && screen.id, 'Cada tela exige id.'); safeURL(screen.url);
    validateExpectedURL(`Tela ${screen.id}`, screen.expectedURL);
    for (const state of [{steps: screen.steps ?? []}, ...(screen.states ?? [])]) {
      validateSteps(state.steps);
    }
    validateProfileList(`Tela ${screen.id}`, screen.profiles, declared); validateLabels(`Tela ${screen.id}`, screen);
    const states = screen.states ?? [{id: 'initial', steps: []}];
    assert(states.length > 0 && states.every(s => s.id), 'Cada estado exige id.');
    assert(new Set(states.map(s => s.id)).size === states.length, 'IDs de estado duplicados na tela.');
  }
  const journeyIds = (config.journeys ?? []).map(j => j?.id);
  assert(new Set(journeyIds).size === journeyIds.length, 'IDs de jornadas duplicados.');
  for (const journey of config.journeys ?? []) {
    assert(typeof journey.id === 'string' && journey.id, 'Cada jornada exige id.');
    assert(!config.screens.some(s => s.id === journey.id), `Jornada ${journey.id}: id colide com o de uma tela.`);
    safeURL(journey.url);
    validateExpectedURL(`Jornada ${journey.id}`, journey.expectedURL);
    assert(Array.isArray(journey.steps) && journey.steps.length > 0, `Jornada ${journey.id}: steps deve ser uma lista não vazia.`);
    assert(journey.allowWrites === undefined || typeof journey.allowWrites === 'boolean', `Jornada ${journey.id}: allowWrites deve ser booleano.`);
    validateSteps(journey.steps); validateProfileList(`Jornada ${journey.id}`, journey.profiles, declared); validateLabels(`Jornada ${journey.id}`, journey);
    const captures = journey.steps.map(s => s.capture).filter(Boolean);
    assert(new Set(captures).size === captures.length, `Jornada ${journey.id}: capture duplicado.`);
    assert(journey.allowWrites === true || !journey.steps.some(s => s.writes === true), `Jornada ${journey.id}: passo com writes: true exige allowWrites: true na jornada.`);
  }
  for (const viewport of config.viewports ?? DEFAULT_VIEWPORTS) {
    assert(Number.isInteger(viewport.width) && Number.isInteger(viewport.height) && viewport.width > 0 && viewport.height > 0, 'Viewport inválido.');
  }
  return config;
}
export function flattenTokens(input, prefix = [], result = []) {
  if (!input || typeof input !== 'object') return result;
  if ('$value' in input || ('value' in input && ('type' in input || typeof input.value !== 'object'))) {
    result.push({name: prefix.join('.'), value: input.$value ?? input.value, type: input.$type ?? input.type ?? 'unknown'});
  } else for (const [key, value] of Object.entries(input)) {
    if (!key.startsWith('$')) flattenTokens(value, [...prefix, key], result);
  }
  return result;
}
export function loadDS(file) {
  let resolved = path.resolve(file);
  if (fs.statSync(resolved).isDirectory()) resolved = path.join(resolved, 'design-system.audit.json');
  const ds = validateDS(readJSON(resolved));
  ds.tokens = (ds.tokens ?? []).map(t => ({...t, origin: t.origin ?? 'documentation', reviewed: t.reviewed ?? false}));
  for (const tokenFile of ds.tokenFiles ?? []) {
    const location = path.resolve(path.dirname(resolved), tokenFile.path);
    const tokens = flattenTokens(readJSON(location));
    ds.tokens.push(...tokens.map(t => ({...t, source: tokenFile.source, cssVariable: tokenFile.variables?.[t.name], origin: 'code', reviewed: true})));
  }
  ds.tokenWarnings = [];
  for (const root of ds.tokenRoots ?? []) {
    const {tokens, unsupported} = extractCssTokens(path.resolve(path.dirname(resolved), root));
    ds.tokens.push(...tokens);
    ds.tokenWarnings.push(...unsupported.map(u => ({...u, root})));
  }
  return {ds, file: resolved};
}

export function classifyChange(finding, sourceIndex) {
  let types = finding.changeTypes;
  if (!types) {
    if (finding.rule.startsWith('ds-style') || finding.rule === 'ds-token-literal') types = ['CSS'];
    else if (finding.rule.startsWith('behavior-')) types = ['JavaScript', 'HTML-semantics'];
    else if (finding.changeHint) types = finding.changeHint;
    else if (['source-outside-catalog', 'ds-unknown-component'].includes(finding.rule)) types = ['Design-system'];
    else if (finding.rule === 'ds-native-element') types = ['HTML-structure', 'JavaScript', 'Design-system'];
    else types = ['HTML-attributes'];
  }
  const files = sourceIndex?.consumers?.[finding.component] ?? [];
  const unresolvedIdentity = ['source-outside-catalog', 'ds-unknown-component'].includes(finding.rule);
  const shared = files.length > 1 || finding.scope === 'shared-component' || finding.scope === 'global-token';
  const reasons = [];
  if (types.includes('JavaScript')) reasons.push('Pode exigir alteração de interação e testes de estados/foco.');
  if (types.includes('HTML-structure')) reasons.push('Pode alterar semântica, composição e ordem do conteúdo.');
  if (shared) reasons.push('Alcance compartilhado. Validar os consumidores antes da correção.');
  if (files.length) reasons.push(`${files.length} arquivo(s) consumidor(es) identificado(s) estaticamente, o que não equivale a uso em produção.`);
  if (!files.length) reasons.push(finding.sourceLocation && !unresolvedIdentity
    ? 'Local de uso identificado, com implementação e dependências não verificadas integralmente.'
    : 'Sem rastreabilidade suficiente à implementação: esforço e alcance não verificados.');
  let level = 'indeterminate';
  if (finding.sourceLocation && !unresolvedIdentity) level = shared || types.includes('JavaScript') || types.includes('HTML-structure') ? 'medium' : 'low';
  if (!unresolvedIdentity && ((finding.sourceLocation && files.length >= 10) || finding.scope === 'global-token')) level = 'high';
  return {types, level, confidence: finding.sourceLocation && !unresolvedIdentity ? 'medium' : 'low', basis: 'estimate',
    scope: finding.scope ?? (shared ? 'shared-component' : 'unverified'), consumerFiles: files, reasons,
    note: 'Natureza sugerida da correção. CSS não implica baixo esforço. Confirmar com código, diff e reexecução. Sem estimativa de horas.'};
}
// Região retangular do parecer entra na chave só quando existe, para não alterar as impressões digitais já gravadas.
export function occurrenceKey(finding) {
  const r = finding.region && !finding.region.selector ? [[finding.region.x, finding.region.y, finding.region.width, finding.region.height]] : [];
  return hash([finding.category, finding.rule, finding.screen, finding.state, finding.viewport, finding.profile, finding.selector, finding.component, finding.sourceLocation, ...r]);
}
// Caixa inteiramente acima ou à esquerda da página não tem como ser marcada na captura.
export const visibleBox = box => box && box.x + box.width > 0 && box.y + box.height > 0 ? box : null;
export function finalizeFindings(findings, sourceIndex, previous = []) {
  const previousIds = new Set(previous.map(f => f.fingerprint));
  const seen = new Set();
  const current = [];
  for (const finding of findings) {
    finding.fingerprint = occurrenceKey(finding);
    if (seen.has(finding.fingerprint)) continue;
    seen.add(finding.fingerprint);
    current.push({...finding, id: 'F-' + finding.fingerprint.slice(0, 8),
      lifecycle: previousIds.has(finding.fingerprint) ? 'persisting' : 'new',
      change: classifyChange(finding, sourceIndex)});
  }
  return {findings: current, absentFromCurrent: previous.filter(f => !seen.has(f.fingerprint)).map(f => ({...f, lifecycle: 'not-observed',
    note: 'Não observado nesta execução. Só confirmar resolução se a mesma cobertura e configuração forem preservadas.'}))};
}
export function groupFindings(findings) {
  const groups = new Map();
  for (const f of findings) {
    const consistency = f.category === 'consistency' && f.consistencyGroup;
    const key = consistency ? hash(['consistency', f.consistencyGroup, f.variantSignature ?? null]) : hash([f.rule, f.component || f.selector, f.sourceLocation || f.screen]);
    if (!groups.has(key)) groups.set(key, {id: key, rule: f.rule, component: f.component, basis: consistency ? f.evidence?.method ?? 'computed-style-comparison' : f.sourceLocation ? 'shared-source-location' : 'similar-symptoms-not-proven-root-cause',
      ...(consistency ? {consistencyGroup: f.consistencyGroup} : {}), findings: []});
    groups.get(key).findings.push(f.id);
  }
  return [...groups.values()];
}
export function summarizeDS(ds, findings, sourceIndex) {
  const reviews = [];
  if (!ds.catalogComplete) reviews.push({type: 'coverage', status: 'needs-review', title: 'Catálogo parcial: ausência no catálogo não comprova ausência no design system.'});
  for (const c of ds.components) {
    const defects = findings.filter(f => f.component === c.id && f.targetKind === 'design-system' && f.status === 'confirmed');
    if (defects.length) reviews.push({type: 'component-defect', status: 'confirmed', component: c.id,
      title: 'Falha reproduzida em amostra do componente oficial.', evidence: defects.map(f => f.id)});
    const used = sourceIndex?.consumers?.[c.id]?.length ?? 0;
    if (used >= 10) reviews.push({type: 'reach', status: 'observation', component: c.id, title: `${used} arquivos consumidores: priorizar validação do impacto compartilhado.`});
  }
  const outside = findings.filter(f => f.rule === 'source-outside-catalog');
  const byName = new Map();
  for (const f of outside) { const items = byName.get(f.component) ?? []; items.push(f); byName.set(f.component, items); }
  for (const [name, items] of byName) if (items.length >= 3) reviews.push({type: 'catalog-gap-candidate', status: 'hypothesis', component: name,
    title: 'Componente fora do catálogo aparece repetidamente. Investigar consolidação, exceção legítima ou lacuna.', evidence: items.map(f => f.id)});
  return reviews;
}
