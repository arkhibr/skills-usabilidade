#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {ANONYMOUS, assertStatesOutsideOutput, DEFAULT_VIEWPORTS, assert, loadDS, readJSON, writeJSON, safeURL, publicURL, hash, validateTargets, finalizeFindings, groupFindings, summarizeDS, visibleBox} from './core.mjs';
import {analyzeSource} from './source.mjs';
import {collectSnapshot} from './snapshot.mjs';
import {analyzeConsistency} from './consistency.mjs';
import {renderMarkdown, renderCSV} from './report.mjs';
import {renderSelfContained} from './images.mjs';
import {assignLane} from './lanes.mjs';
import {collectMessages, lintMessages, summarizeMessages, MESSAGE_RULES_VERSION} from './messages.mjs';

const help = `Coletar evidências para a avaliação heurística: capturas, retratos do DOM, mensagens, consistência e design system. Node >=24.
  node scripts/audit.mjs --design-system contrato.json --targets telas.json --output ./resultado
  O contrato é derivado das fontes NATIVAS pela skill; consulte references/inputs.md.
  Opcionais: --source /repositorio --baseline resultado-anterior/audit.json
  O parecer heurístico e as localizações entram depois, em scripts/finalize.mjs.
  Não acessa serviços pagos ou APIs de IA. Não descobre jornadas nem componentes por aparência.`;

export function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    assert(argv[i].startsWith('--'), 'Argumento inválido: ' + argv[i]);
    const key = argv[i].slice(2);
    if (key === 'help') {args.help = true; continue;}
    assert(['design-system', 'targets', 'output', 'source', 'baseline'].includes(key), 'Opção desconhecida: ' + key);
    assert(argv[i + 1] && !argv[i + 1].startsWith('--'), 'Opção sem valor: ' + key);
    args[key] = argv[++i];
  }
  if (!args.help) for (const key of ['design-system', 'targets', 'output']) assert(args[key], 'Falta --' + key);
  return args;
}
function stepValue(step) {
  if (!step.valueFromEnv) return step.value;
  assert(step.valueFromEnv in process.env, 'Variável de ambiente ausente para um passo de interação.');
  return process.env[step.valueFromEnv];
}
async function poll(check, timeout) {
  const end = Date.now() + timeout;
  for (;;) {
    let ok = false; try {ok = await check();} catch {}
    if (ok) return;
    if (Date.now() >= end) throw new Error('Tempo esgotado.');
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}
export async function executeStep(page, step, timeout) {
  const locator = page.locator(step.selector);
  const value = stepValue(step);
  switch (step.action) {
    case 'click': return locator.click({timeout});
    case 'fill': return locator.fill(String(value), {timeout});
    case 'press': return locator.press(String(value), {timeout});
    case 'check': return locator.check({timeout});
    case 'uncheck': return locator.uncheck({timeout});
    case 'selectOption': return locator.selectOption(value, {timeout});
    case 'hover': return locator.hover({timeout});
    case 'waitFor': return locator.waitFor({state: step.state ?? 'visible', timeout});
    case 'expectFocused': return poll(() => locator.first().evaluate(el => el === document.activeElement, null, {timeout: 200}), timeout);
    case 'expectAttribute': return poll(async () => (await locator.first().getAttribute(step.property, {timeout: 200})) === String(value), timeout);
    case 'expectVisible': return locator.waitFor({state: 'visible', timeout});
    case 'expectHidden': return locator.waitFor({state: 'hidden', timeout});
    case 'expectCount': return poll(async () => (await locator.count()) === Number(value), timeout);
  }
}
async function domContract(page, component, contract) {
  const root = page.locator(component.selector);
  const roots = await root.count();
  const failures = [];
  if (roots > 1000) throw new Error('Mais de 1000 instâncias para o seletor do componente. Restrinja o escopo.');
  for (let i = 0; i < roots; i++) {
    const container = root.nth(i);
    if (!(await container.isVisible())) continue;
    const loc = contract.selector ? container.locator(contract.selector) : container;
    if (contract.type === 'count') {
      const actual = await loc.count();
      if ((contract.min !== undefined && actual < contract.min) || (contract.max !== undefined && actual > contract.max)) failures.push({index: i, actual, expected: `min=${contract.min ?? 0}, max=${contract.max ?? '∞'}`, selector: `${component.selector} >> nth=${i}${contract.selector ? ` >> ${contract.selector}` : ''}`});
      continue;
    }
    const count = await loc.count();
    if (count > 1000) throw new Error('Contrato com mais de 1000 elementos. Restrinja o seletor.');
    for (let j = 0; j < count; j++) {
      const item = loc.nth(j); if (!(await item.isVisible())) continue;
      let actual; let expected = contract.expected;
      if (contract.type === 'attribute') actual = await item.getAttribute(contract.property);
      else {
        const result = await item.evaluate((el, {property, expected}) => {
          const actual = getComputedStyle(el).getPropertyValue(property).trim();
          const probe = el.cloneNode(false); probe.removeAttribute('id'); probe.setAttribute('aria-hidden', 'true');
          probe.style.setProperty(property, String(expected), 'important');
          if (property !== 'position') probe.style.setProperty('position', 'absolute', 'important');
          if (property !== 'visibility') probe.style.setProperty('visibility', 'hidden', 'important');
          el.parentElement.appendChild(probe);
          const normalized = getComputedStyle(probe).getPropertyValue(property).trim(); probe.remove();
          return {actual, expected: normalized};
        }, {property: contract.property, expected});
        actual = result.actual; expected = result.expected;
      }
      const wanted = Array.isArray(expected) ? expected : [expected];
      const matches = contract.type === 'attribute' && contract.match === 'includesToken' ? actual !== null && wanted.some(token => actual.split(/\s+/).includes(token)) : wanted.includes(actual);
      if (!matches) failures.push({index: i, childIndex: j, actual, expected, selector: `${component.selector} >> nth=${i}${contract.selector ? ` >> ${contract.selector} >> nth=${j}` : ''}`});
    }
  }
  return {roots, failures};
}
async function collectDS(page, ds, base, inventory) {
  const findings = [];
  for (const c of ds.components.filter(c => c.selector)) {
    inventory[c.id] = (inventory[c.id] ?? 0) + await page.locator(c.selector).count();
    for (const contract of c.contracts ?? []) {
      const result = await domContract(page, c, contract);
      for (const failure of result.failures) findings.push({...base, category: 'design-system', rule: `ds-${contract.type}:${c.id}:${contract.id}`,
        status: 'confirmed', severity: contract.severity ?? 'moderate', component: c.id,
        title: contract.title ?? `Contrato ${contract.id} divergente`, selector: failure.selector,
        actual: failure.actual, expected: failure.expected, reference: contract.reference,
        impact: contract.impact ?? 'O comportamento ou a apresentação diverge do contrato explícito do design system.',
        recommendation: contract.recommendation ?? 'Aplicar o contrato nativo e reexecutar os testes nos consumidores.',
        changeTypes: contract.changeTypes ?? (contract.type === 'style' ? ['CSS'] : contract.type === 'count' ? ['HTML-structure'] : ['HTML-attributes']),
        evidence: {instance: failure.index, child: failure.childIndex, identity: 'Seletor do DOM configurado, origem no código não comprovada.'}});
    }
  }
  if (ds.identityAttribute) {
    assert(/^data-[a-z0-9-]+$/.test(ds.identityAttribute), 'identityAttribute deve ser atributo data-* válido.');
    const known = new Set(ds.components.map(c => c.id));
    const nodes = await page.locator(`[${ds.identityAttribute}]`).evaluateAll((els, attr) => els.map(el => ({id: el.getAttribute(attr)})), ds.identityAttribute);
    for (const id of new Set(nodes.map(n => n.id))) if (!known.has(id)) findings.push({...base, category: 'catalog', rule: 'ds-unknown-component',
      status: 'needs-review', severity: 'minor', component: id, title: 'Componente instrumentado sem correspondência no catálogo',
      selector: `[${ds.identityAttribute}=${JSON.stringify(id)}]`, actual: id, expected: 'ID cadastrado ou exceção documentada.',
      impact: 'Não foi possível vincular o componente ao contrato fornecido.', recommendation: 'Verificar versão, alias, composição e completude do catálogo antes de concluir que existe uma lacuna.'});
  }
  for (const rule of ds.nativeElements ?? []) {
    if (await page.locator(rule.selector).count()) findings.push({...base, category: 'catalog', rule: 'ds-native-element', status: 'needs-review', severity: 'moderate',
      title: 'Elemento potencialmente fora do componente oficial', component: rule.replacement, selector: rule.selector,
      actual: rule.selector, expected: rule.replacement, reference: rule.reference,
      impact: 'O DOM não comprova a origem do componente. Uma implementação oficial também pode produzir este elemento.',
      recommendation: 'Rastrear no código antes de substituir. Verificar exceções e requisitos não cobertos pelo componente oficial.'});
  }
  return findings;
}
async function decorateEvidence(page, findings, screenshot) {
  const {x, y, height} = await page.evaluate(() => ({x: scrollX, y: scrollY, height: document.documentElement.scrollHeight}));
  const scroll = {x, y};
  for (const f of findings) {
    f.screenshot = screenshot; f.pageHeight = height;
    if (!f.selector) continue;
    try {
      const loc = page.locator(f.selector).first();
      const box = await loc.boundingBox({timeout: 500});
      const pageBox = box && visibleBox({x: box.x + scroll.x, y: box.y + scroll.y, width: box.width, height: box.height});
      if (pageBox) f.box = pageBox;
    } catch {f.annotationUnavailable = true;}
  }
}
const NAVIGATION_ERROR = 'URL final diferente da esperada. Configure expectedURL para redirecionamentos intencionais.';
// Falha a linha quando a página caiu no login, seja na abertura, seja depois de um passo.
export function sessionGuard(page, target, {profile, loginPattern}) {
  return () => {
    if (loginPattern && loginPattern.test(page.url()) && !loginPattern.test(target.expectedURL ?? target.url)) throw new Error(`Sessão expirada ou login necessário para o perfil ${profile}`);
  };
}
async function openTarget(page, target, {profile, timeout, loginPattern}) {
  const requireSession = sessionGuard(page, target, {profile, loginPattern});
  const response = await page.goto(safeURL(target.url), {waitUntil: 'domcontentloaded', timeout});
  requireSession();
  if (response && response.status() >= 400) throw new Error(`HTTP ${response.status()}`);
  if (target.readySelector) {
    try {await page.locator(target.readySelector).waitFor({state: 'visible', timeout});}
    catch (error) {requireSession(); throw error;}
  }
  requireSession();
  const expectedURL = new URL(target.expectedURL ?? target.url); const observedURL = new URL(page.url());
  if (expectedURL.origin !== observedURL.origin || expectedURL.pathname !== observedURL.pathname || (expectedURL.search && expectedURL.search !== observedURL.search)) throw new Error(NAVIGATION_ERROR);
  await page.evaluate(() => document.fonts.ready);
}
function behaviorFinding(base, step) {
  return {...base, category: 'behavior', rule: 'behavior-' + step.action, status: step.confirmed === true ? 'confirmed' : 'needs-review', severity: step.severity ?? 'moderate',
    title: step.title ?? `Expectativa ${step.action} não atendida`, selector: step.selector, component: step.component,
    expected: step.valueFromEnv ? '[protected]' : step.value ?? step.action, actual: 'Expectativa não atendida dentro do timeout configurado.', reference: step.reference,
    impact: step.impact ?? 'A interação observada não corresponde ao cenário explicitamente configurado.',
    recommendation: step.recommendation ?? 'Investigar comportamento e precondições e reexecutar este cenário.', evidence: {method: 'scripted-assertion'}};
}
// Coleta por captura: contratos do design system, mensagens exibidas, screenshot de página inteira e caixas dos achados.
// Usada por telas (uma captura por estado) e por passos de jornada com `capture`.
export async function collectCapture(page, {base, ds, config, out, viewport, evidenceId, inventory}) {
  const findings = [];
  findings.push(...await collectDS(page, ds, base, inventory));
  const messages = await collectMessages(page, {maskSelectors: config.maskSelectors ?? []});
  findings.push(...lintMessages(messages, base));
  const screenshot = `screens/${evidenceId}.png`;
  const masks = (config.maskSelectors ?? []).map(selector => page.locator(selector));
  await page.screenshot({path: path.join(out, screenshot), fullPage: true, animations: 'disabled', mask: masks});
  await decorateEvidence(page, findings, screenshot);
  const snapshotData = await collectSnapshot(page, {identityAttribute: ds.identityAttribute, maskSelectors: config.maskSelectors ?? []});
  const snapshot = `snapshots/${evidenceId}.json`;
  writeJSON(path.join(out, snapshot), snapshotData);
  const presence = [];
  for (const rule of ds.presenceRules ?? []) {
    try {
      const scopeLoc = page.locator(rule.scopeSelector); const scope = await scopeLoc.count(); let missing = 0;
      if (scope > 1000) throw new Error('Mais de 1000 ocorrências para scopeSelector. Restrinja o seletor.');
      for (let i = 0; i < scope; i++) if (!(await scopeLoc.nth(i).locator(rule.requiredSelector).count())) missing++;
      presence.push({id: rule.id, scope, missing});
    } catch (error) {presence.push({id: rule.id, scope: 0, missing: 0, error: String(error.message).slice(0, 200)});}
  }
  const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  return {findings, screenshot, snapshot, presence, pageHeight, messages, truncated: snapshotData.truncated, frameCount: page.frames().length - 1};
}
export async function audit(args) {
  const {ds} = loadDS(args['design-system']);
  const configFile = path.resolve(args.targets); const config = validateTargets(readJSON(configFile), path.dirname(configFile));
  const out = path.resolve(args.output);
  assertStatesOutsideOutput(config, path.dirname(configFile), out);
  assert(!fs.existsSync(path.join(out, 'audit.json')), 'Diretório já contém uma avaliação. Escolha novo --output para preservar o histórico.');
  fs.mkdirSync(path.join(out, 'screens'), {recursive: true}); fs.mkdirSync(path.join(out, 'snapshots'), {recursive: true});
  const findings = []; const coverage = []; const inventory = {}; const warnings = [];
  const sourceIndex = args.source ? analyzeSource(args.source, ds) : null;
  if (sourceIndex) findings.push(...sourceIndex.findings);
  else warnings.push('Sem sourceRoot: origem dos componentes e complexidade da alteração não verificadas no código.');
  if (sourceIndex?.unsupported.length) warnings.push(`${sourceIndex.unsupported.length} arquivo(s)/valor(es) não analisado(s) integralmente. Consultar sourceIndex.unsupported no JSON.`);
  const previous = args.baseline ? readJSON(args.baseline) : null;
  const signatures = {designSystem: hash(ds), targets: hash(config), messageRules: MESSAGE_RULES_VERSION};
  const baselineComparable = previous ? JSON.stringify(previous.signatures) === JSON.stringify(signatures) : false;
  if (previous && !baselineComparable) warnings.push('Baseline com configuração/versão diferente: não inferir resolução nem melhora de cobertura.');
  const viewports = config.viewports ?? DEFAULT_VIEWPORTS;
  if (config.wcagTags) warnings.push('wcagTags ignorado: a verificação WCAG saiu desta skill na versão 3.0.0.');
  const browser = await chromium.launch({headless: true,
    ...(process.env.AUDIT_BROWSER_EXECUTABLE ? {executablePath: process.env.AUDIT_BROWSER_EXECUTABLE} : {}),
    ...(process.env.AUDIT_BROWSER_ARGS ? {args: JSON.parse(process.env.AUDIT_BROWSER_ARGS)} : {})});
  try {
    const profileStates = new Map((config.profiles ?? []).map(p => [p.id, p.storageState]));
    const loginPattern = config.loginURLPattern ? new RegExp(config.loginURLPattern) : null;
    const newContext = (profile, viewport) => {
      const storageFile = profileStates.get(profile) ?? (profile === ANONYMOUS ? config.storageState : undefined);
      const storageState = storageFile ? path.resolve(path.dirname(configFile), storageFile) : undefined;
      return browser.newContext({viewport, storageState, bypassCSP: true, locale: config.locale ?? 'pt-BR', colorScheme: config.colorScheme ?? 'light', reducedMotion: 'reduce'});
    };
    for (const screen of config.screens) for (const profile of screen.profiles ?? [ANONYMOUS]) for (const viewport of viewports) for (const state of screen.states ?? [{id: 'initial', steps: []}]) {
      const base = {screen: screen.id, profile, state: state.id, viewport: `${viewport.width}x${viewport.height}`, url: publicURL(screen.url), targetKind: screen.kind ?? 'application'};
      const evidenceId = hash([screen.id, profile, state.id, viewport]);
      const row = {...base, kind: 'screen', module: screen.module, title: screen.title, status: 'not-run', messages: {total: 0, byKind: {}}};
      if (screen.include?.length || screen.exclude?.length) warnings.push(`${screen.id}: include e exclude ignorados, porque restringiam apenas a verificação WCAG retirada na versão 3.0.0.`);
      const context = await newContext(profile, viewport);
      const page = await context.newPage();
      const current = []; const timeout = config.timeoutMs ?? 10000;
      try {
        await openTarget(page, screen, {profile, timeout, loginPattern});
        const requireSession = sessionGuard(page, screen, {profile, loginPattern});
        let stepsComplete = true;
        for (const step of [...(screen.steps ?? []), ...(state.steps ?? [])]) {
          try {await executeStep(page, step, timeout);}
          catch {
            requireSession();
            stepsComplete = false;
            if (!step.action.startsWith('expect')) throw new Error(`Não foi possível executar ${step.action} no seletor informado.`);
            current.push(behaviorFinding(base, step));
            break;
          }
          requireSession();
        }
        requireSession();
        const capture = await collectCapture(page, {base, ds, config, out, viewport, evidenceId, inventory});
        current.push(...capture.findings);
        row.status = stepsComplete ? 'evaluated' : 'partial-state';
        row.messages = summarizeMessages([capture.messages]); row.messageList = capture.messages; row.frameCount = capture.frameCount; row.screenshot = capture.screenshot; row.snapshot = capture.snapshot; row.presence = capture.presence; row.pageHeight = capture.pageHeight;
        for (const t of capture.truncated) warnings.push(`${screen.id}/${state.id}: retrato do DOM limitado a ${t.role} (${t.total} elementos encontrados).`);
        if (capture.frameCount) warnings.push(`${screen.id}/${state.id}: ${capture.frameCount} iframe(s). A injeção e a auditoria dos frames não foram verificadas individualmente.`);
        findings.push(...current);
      } catch (error) {
        row.status = 'failed'; row.error = String(error.message).slice(0, 300);
        findings.push(...current);
      } finally {coverage.push(row); await context.close();}
    }
    // Jornada: um único contexto por perfil e viewport; o estado persiste entre os passos.
    for (const journey of config.journeys ?? []) for (const profile of journey.profiles ?? [ANONYMOUS]) for (const viewport of viewports) {
      const viewportLabel = `${viewport.width}x${viewport.height}`;
      const base = {screen: journey.id, profile, viewport: viewportLabel, url: publicURL(journey.url), targetKind: journey.kind ?? 'application'};
      const row = {screen: journey.id, profile, state: 'journey', viewport: viewportLabel, url: base.url, kind: 'journey', module: journey.module, title: journey.title, status: 'evaluated',
        messages: {total: 0, byKind: {}}, steps: []};
      const context = await newContext(profile, viewport);
      const page = await context.newPage(); const timeout = config.timeoutMs ?? 10000;
      try {
        await openTarget(page, journey, {profile, timeout, loginPattern});
        const requireSession = sessionGuard(page, journey, {profile, loginPattern});
        for (const [index, step] of journey.steps.entries()) {
          const capture = step.capture; const stepBase = {...base, state: capture ?? `passo-${index + 1}`};
          const stepFailed = error => {
            if (capture) row.steps.push({capture, screenshot: null, snapshot: null, status: 'failed'});
            row.failedStep = index; return error;
          };
          let status = 'evaluated';
          try {await executeStep(page, step, timeout);}
          catch {
            try {requireSession();} catch (error) {throw stepFailed(error);}
            if (!step.action.startsWith('expect')) throw stepFailed(new Error(`Passo ${index + 1}: não foi possível executar ${step.action} no seletor informado.`));
            findings.push(behaviorFinding(stepBase, step));
            status = 'partial-state'; row.status = 'partial-state';
          }
          try {requireSession();} catch (error) {throw stepFailed(error);}
          if (capture) {
            const evidenceId = hash([journey.id, profile, capture, viewport]);
            const result = await collectCapture(page, {base: stepBase, ds, config, out, viewport, evidenceId, inventory});
            findings.push(...result.findings);
            row.messages = summarizeMessages([...row.steps.map(s => s.messageList), result.messages]);
            row.frameCount = (row.frameCount ?? 0) + result.frameCount;
            if (result.frameCount) warnings.push(`${journey.id}/${capture}: ${result.frameCount} iframe(s). A injeção e a auditoria dos frames não foram verificadas individualmente.`);
            row.steps.push({capture, screenshot: result.screenshot, snapshot: result.snapshot, presence: result.presence, pageHeight: result.pageHeight, messageList: result.messages, status});
            for (const t of result.truncated) warnings.push(`${journey.id}/${capture}: retrato do DOM limitado a ${t.role} (${t.total} elementos encontrados).`);
          }
          if (status === 'partial-state') break;
        }
      } catch (error) {
        row.status = 'failed'; row.error = String(error.message).slice(0, 300);
      } finally {coverage.push(row); await context.close();}
    }
  } finally {await browser.close();}
  const captures = coverage.flatMap(row => row.kind === 'journey'
    ? row.steps.filter(s => s.snapshot).map(s => ({screen: row.screen, state: s.capture, profile: row.profile, viewport: row.viewport, module: row.module, screenshot: s.screenshot, pageHeight: s.pageHeight, snapshotFile: s.snapshot, presence: s.presence}))
    : row.snapshot ? [{screen: row.screen, state: row.state, profile: row.profile, viewport: row.viewport, module: row.module, screenshot: row.screenshot, pageHeight: row.pageHeight, snapshotFile: row.snapshot, presence: row.presence}] : []);
  for (const cap of captures) {
    cap.snapshot = readJSON(path.join(out, cap.snapshotFile));
    for (const p of cap.presence ?? []) if (p.error) warnings.push(`${cap.screen}/${cap.state}: regra de presença ${p.id} não avaliada (${p.error}).`);
  }
  const consistency = analyzeConsistency(captures, ds);
  findings.push(...consistency.findings);
  for (const w of ds.tokenWarnings ?? []) warnings.push(`Arquivo de tokens não analisado: ${path.join(w.root, w.file)} (${w.reason}).`);
  for (const c of ds.components) {
    if (!c.selector) warnings.push(`${c.id}: sem mapeamento DOM, contratos renderizados não exercitados.`);
    else if (!inventory[c.id]) warnings.push(`${c.id}: nenhuma instância encontrada no escopo, contratos do componente não exercitados.`);
  }
  const finalized = finalizeFindings(findings, sourceIndex, previous?.findings);
  for (const f of finalized.findings) f.lane = assignLane(f);
  const result = {schemaVersion: '2.0', generatedAt: new Date().toISOString(), designSystem: {name: ds.name, sources: ds.sources, catalogComplete: ds.catalogComplete},
    signatures, baselineComparable, configuration: {viewports, locale: config.locale ?? 'pt-BR', colorScheme: config.colorScheme ?? 'light', screenshots: 'fullPage', chromium: browser.version()},
    coverage, inventory, sourceIndex, consistency: {groups: consistency.groups}, ...finalized, groups: groupFindings(finalized.findings),
    designSystemReview: summarizeDS(ds, finalized.findings, sourceIndex), warnings: [...new Set(warnings)],
    limitations: ['Resultados válidos apenas para os estados, viewports e regras executados.', 'A skill não verifica acessibilidade WCAG e não atribui nota universal de usabilidade.',
      'Mensagens só são analisadas nos estados que a coleta provocou. Estado de erro, sucesso ou vazio não declarado no targets.json não é avaliado.',
      'Screenshots estáticas não permitem testar teclado nem comprovar origem de componentes.', 'Comparação visual com baseline aprovada não comprova correção de design.',
      'Críticas de usabilidade são hipóteses a validar com especialistas e usuários.', 'Complexidade é estimada, não medida em horas. Rastrear código e validar diff para confirmá-la.']};
  writeJSON(path.join(out, 'audit.json'), result);
  fs.writeFileSync(path.join(out, 'report.html'), await renderSelfContained(result, {screensDir: path.join(out, 'screens')}));
  fs.writeFileSync(path.join(out, 'summary.md'), renderMarkdown(result));
  fs.writeFileSync(path.join(out, 'findings.csv'), renderCSV(result));
  const failed = coverage.filter(c => c.status !== 'evaluated').length;
  console.log(JSON.stringify({output: out, findings: result.findings.length, evaluated: coverage.length - failed, partialOrFailed: failed}));
  return result;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {const args = parseArgs(process.argv.slice(2)); if (args.help) console.log(help); else await audit(args);}
  catch (error) {console.error('Auditoria não concluída: ' + error.message); process.exitCode = 1;}
}
