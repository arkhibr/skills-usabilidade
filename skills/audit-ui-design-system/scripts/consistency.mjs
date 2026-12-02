// Consistência entre telas: compara estilos computados de elementos equivalentes (mesmo papel e componente ou classe) e confronta com tokens de cor.
// Função pura: recebe os retratos já carregados, sem navegador nem disco.
import {hash} from './core.mjs';
import {normalizeColor} from './tokens.mjs';

export const SIGNATURE_STYLES = ['color', 'background-color', 'border-color', 'border-radius', 'font-size', 'font-weight', 'height'];
export const UTILITY = /^(mt|mb|ml|mr|p[trblxy]?|m[trblxy]?|d|col|row|w|h|text|bg)-/;
const HETEROGENEOUS = new Set(['heading', 'img']);
const transparent = c => /^rgba\(.*,\s*0\)$/.test(c);

export function groupKey(element) {
  if (element.dsComponent) return `${element.role}:${element.dsComponent}`;
  if (HETEROGENEOUS.has(element.role)) return null;
  const classes = element.classes ?? [];
  const cls = classes.find(c => !UTILITY.test(c)); if (!cls) return null;
  // Modificadores BEM (bloco--variante) separam variantes intencionais do mesmo componente.
  const modifiers = [...new Set(classes.filter(c => c.includes('--') && c !== cls))].sort();
  return [`${element.role}.${cls}`, ...modifiers].join('.');
}
function colorIndex(tokens) {
  const index = new Map();
  for (const t of tokens ?? []) {
    const value = normalizeColor(t.value); if (!value) continue;
    const prev = index.get(value); if (!prev || trust(t) > trust(prev)) index.set(value, t);
  }
  return index;
}
// Altura automática ou de elemento inline acompanha o conteúdo e não distingue variantes.
const ignoredHeight = element => element.styles?.height === 'auto' || element.styles?.display === 'inline';
function variantOf(element) {
  const styles = {};
  for (const p of SIGNATURE_STYLES) { const v = p === 'height' && ignoredHeight(element) ? '' : element.styles?.[p] ?? ''; styles[p] = p.endsWith('color') ? normalizeColor(v) ?? v : v; }
  return {styles, signature: hash(SIGNATURE_STYLES.map(p => styles[p]))};
}
// Token casado pelo fundo quando visível, senão pela cor do texto. border-color só entra na assinatura.
const matchColor = styles => styles['background-color'] && !transparent(styles['background-color']) ? styles['background-color'] : styles.color;
const trust = t => (t.origin === 'code' ? 2 : 0) + (t.reviewed ? 1 : 0);

export function analyzeConsistency(captures, ds) {
  const tokens = colorIndex(ds?.tokens);
  const groups = new Map(); const findings = [];
  for (const cap of captures) {
    for (const element of cap.snapshot?.elements ?? []) {
      const key = groupKey(element); if (!key) continue;
      const id = hash(['consistency', cap.viewport, key]);
      if (!groups.has(id)) groups.set(id, {id, role: element.role, key, viewport: cap.viewport, component: element.dsComponent ?? null, variants: new Map()});
      const {styles, signature} = variantOf(element);
      const variants = groups.get(id).variants;
      if (!variants.has(signature)) {
        const match = tokens.get(matchColor(styles)) ?? null;
        variants.set(signature, {signature, styles, screens: [], count: 0, tokenMatch: match?.name ?? null, token: match, first: {cap, element}});
      }
      const v = variants.get(signature); v.count++;
      if (!v.screens.includes(cap.screen)) v.screens.push(cap.screen);
    }
  }
  const out = [];
  for (const g of groups.values()) {
    const list = [...g.variants.values()];
    const ordered = [...list].sort((a, b) => b.screens.length - a.screens.length || Number(Boolean(b.tokenMatch)) - Number(Boolean(a.tokenMatch)) || b.count - a.count);
    const dominant = ordered[0];
    const screens = new Set(list.flatMap(v => v.screens));
    out.push({id: g.id, role: g.role, key: g.key, viewport: g.viewport, variants: list.map(({signature, styles, screens, count, tokenMatch}) => ({signature, styles, screens, count, tokenMatch})), dominant: dominant.signature});
    if (list.length < 2 || screens.size < 2) continue;
    // Referência: variante com token mais confiável (código, depois documentação revisada), a dominante vence no empate.
    const reference = ordered.filter(v => v.token).reduce((best, v) => !best || trust(v.token) > trust(best.token) ? v : best, null);
    for (const v of ordered.slice(1)) {
      const untokenized = !v.tokenMatch;
      const trusted = reference && (reference.token.origin === 'code' || reference.token.reviewed === true);
      const status = untokenized && trusted ? 'confirmed' : 'needs-review';
      const {cap, element} = v.first; const target = reference && reference !== v ? reference : dominant;
      findings.push({screen: cap.screen, state: cap.state, profile: cap.profile, viewport: cap.viewport, module: cap.module,
        category: 'consistency', rule: `consistency-variant:${g.role}`, heuristic: 4, status, severity: 'moderate',
        component: g.component ?? undefined, selector: element.selector, ...(cap.screenshot ? {screenshot: cap.screenshot, pageHeight: cap.pageHeight} : {}), ...(element.box ? {box: element.box} : {}), consistencyGroup: g.id, variantSignature: v.signature,
        affectedScreens: v.screens, title: `Variação visual em ${g.key}`, actual: v.styles, expected: target.styles,
        ...(reference?.token.source ? {reference: {source: reference.token.source, pointer: reference.token.pointer ?? reference.token.name}} : {}),
        impact: 'Elementos equivalentes com aparência diferente entre telas dificultam reconhecer a função do controle e reduzem a previsibilidade da interface.',
        recommendation: target.tokenMatch ? `Alinhar a variante ao token ${target.tokenMatch} e verificar se a diferença não é intencional.`
          : 'Definir qual variante segue o design system e registrar o token correspondente antes de corrigir as demais.',
        changeTypes: ['CSS'], evidence: {method: 'computed-style-comparison', tokenOrigin: reference?.token.origin ?? null, token: reference?.tokenMatch ?? null}});
    }
  }
  for (const rule of ds?.presenceRules ?? []) {
    for (const cap of captures) {
      const result = (cap.presence ?? []).find(p => p.id === rule.id);
      if (!result || result.error || !(result.missing > 0)) continue;
      findings.push({screen: cap.screen, state: cap.state, profile: cap.profile, viewport: cap.viewport, module: cap.module,
        category: 'consistency', rule: `consistency-presence:${rule.id}`, heuristic: 4, status: 'confirmed', severity: rule.severity ?? 'moderate',
        selector: rule.scopeSelector, ...(cap.screenshot ? {screenshot: cap.screenshot, pageHeight: cap.pageHeight} : {}), consistencyGroup: `presence:${rule.id}`, title: rule.title ?? `Elemento obrigatório ausente em ${rule.role}`,
        actual: `${result.missing} de ${result.scope} sem ${rule.requiredSelector}`, expected: `${rule.requiredSelector} dentro de cada ${rule.scopeSelector}`,
        reference: rule.reference, impact: rule.impact ?? 'O mesmo tipo de elemento se comporta de forma diferente entre telas, o que obriga a pessoa a reaprender a interação.',
        recommendation: rule.recommendation ?? 'Aplicar o padrão declarado no design system a esta ocorrência e reexecutar a avaliação.',
        changeTypes: rule.changeTypes ?? ['HTML-structure'], evidence: {method: 'presence-rule', scope: result.scope, missing: result.missing}});
    }
  }
  return {groups: out, findings};
}
