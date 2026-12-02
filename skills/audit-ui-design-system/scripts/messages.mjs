// Inventário e verificações das mensagens exibidas ao usuário em cada captura.
// O inventário é evidência para o parecer. As verificações automáticas só registram padrões textuais e estruturais
// observáveis e saem como "para revisão": quem decide se o padrão prejudica a pessoa é o parecer.
import {MESSAGE_GUIDELINES} from './message-guidelines.mjs';

export const MESSAGE_RULES_VERSION = '1.0';
export const MESSAGE_KINDS = ['error', 'warning', 'success', 'info', 'confirmation', 'empty', 'loading'];

// Coleta no navegador. Retorna {items, invalidFields}.
export async function collectMessages(page, {maskSelectors = [], max = 100} = {}) {
  return page.evaluate(({maskSelectors, max}) => {
    const masked = el => maskSelectors.some(m => { try {return Boolean(el.closest(m));} catch {return true;} });
    const clip = (value, n = 300) => (value ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
    const visible = el => {
      const r = el.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false;
      const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
    };
    const unique = sel => { try {return document.querySelectorAll(sel).length === 1;} catch {return false;} };
    const selectorOf = el => {
      if (el.id && unique('#' + CSS.escape(el.id))) return '#' + CSS.escape(el.id);
      const parts = []; let node = el;
      while (node && node.nodeType === 1 && node !== document.documentElement) {
        if (node.id && unique('#' + CSS.escape(node.id))) {parts.unshift('#' + CSS.escape(node.id)); break;}
        const name = node.tagName.toLowerCase();
        const same = [...node.parentElement.children].filter(c => c.tagName === node.tagName);
        parts.unshift(same.length > 1 ? `${name}:nth-of-type(${same.indexOf(node) + 1})` : name);
        node = node.parentElement;
      }
      return parts[0].startsWith('#') ? parts.join(' > ') : 'html > ' + parts.join(' > ');
    };
    const box = el => { const r = el.getBoundingClientRect(); return {x: Math.round(r.x + scrollX), y: Math.round(r.y + scrollY), width: Math.round(r.width), height: Math.round(r.height)}; };
    const classText = el => `${typeof el.className === 'string' ? el.className : el.getAttribute('class') ?? ''} ${el.id}`;
    const KEYWORD = /(^|[\s_-])(error|errors|erro|erros|invalid|invalido|danger|alert|alerta|warning|warn|aviso|success|sucesso|toast|snackbar|notification|notificacao|notice|feedback|message|mensagem|msg|empty|vazio|no-?data|sem-?dados|no-?results|validation|validacao|helper-?text|spinner|loading|carregando|skeleton)([\s_-]|$)/i;
    const ROLE_SELECTOR = '[role=alert],[role=alertdialog],[role=status],[role=log],[role=dialog],[role=progressbar],[aria-live]:not([aria-live=off]),[aria-busy=true],output,dialog[open]';
    const fields = [...document.querySelectorAll('input:not([type=hidden]),select,textarea,[role=textbox],[role=combobox]')].filter(visible);
    const isInvalid = el => { if (el.getAttribute('aria-invalid') === 'true') return true; try {return el.matches(':user-invalid');} catch {return false;} };
    const invalid = fields.filter(isInvalid);
    const linked = new Map();
    for (const f of invalid) for (const attr of ['aria-describedby', 'aria-errormessage'])
      for (const id of (f.getAttribute(attr) ?? '').split(/\s+/).filter(Boolean)) { const m = document.getElementById(id); if (m) linked.set(m, f); }
    const candidates = new Set([...document.querySelectorAll(ROLE_SELECTOR), ...linked.keys()]);
    for (const el of document.body.querySelectorAll('*')) if (KEYWORD.test(classText(el))) candidates.add(el);
    const chosen = [...candidates].filter(el => el !== document.body && visible(el) && !['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON', 'LABEL', 'HTML', 'BODY'].includes(el.tagName));
    // Fica o candidato mais externo. Um candidato dentro de outro é parte da mesma mensagem.
    const outer = chosen.filter(el => !chosen.some(o => o !== el && o.contains(el)));
    const fieldName = f => clip((f.labels && [...f.labels].map(l => l.textContent).join(' ')) || f.getAttribute('aria-label') || f.getAttribute('placeholder') || f.getAttribute('name') || '', 120);
    const nearestField = el => {
      if (linked.has(el)) return {field: linked.get(el), association: 'aria'};
      for (const [m, f] of linked) if (el.contains(m)) return {field: f, association: 'aria'};
      // Associação por proximidade só em contêiner pequeno, com um único campo, abaixo do formulário e da região principal.
      let node = el.parentElement;
      for (let depth = 0; node && depth < 3; depth++, node = node.parentElement) {
        if (['BODY', 'MAIN', 'FORM', 'DIALOG'].includes(node.tagName) || ['dialog', 'alertdialog', 'main', 'form'].includes(node.getAttribute('role'))) break;
        const inside = fields.filter(i => node.contains(i));
        if (inside.length === 1) return {field: inside[0], association: 'container'};
        if (inside.length > 1) break;
      }
      return null;
    };
    const kindOf = (el, text, role, field) => {
      const cls = classText(el).toLowerCase();
      const actions = el.querySelectorAll('button,a[href],[role=button]').length;
      if ((role === 'alertdialog' || role === 'dialog' || el.tagName === 'DIALOG') && actions) return 'confirmation';
      if (role === 'progressbar' || el.getAttribute('aria-busy') === 'true' || /spinner|loading|carregando|skeleton/.test(cls) || /^(carregando|aguarde|processando)/i.test(text)) return 'loading';
      if (/(^|[\s_-])(empty|vazio|no-?data|sem-?dados|no-?results)([\s_-]|$)/.test(cls) || /^(nenhum|nenhuma|não há|sem (registros|resultados|dados|itens))/i.test(text)) return 'empty';
      if (/(^|[\s_-])(error|errors|erro|erros|invalid|invalido|danger)([\s_-]|$)/.test(cls) || (field && isInvalid(field.field)) || /\b(erro|falha|inválid[oa]|não foi possível|error|failed)\b/i.test(text)) return 'error';
      if (/(^|[\s_-])(warning|warn|aviso)([\s_-]|$)/.test(cls) || /^(atenção|aviso)\b/i.test(text)) return 'warning';
      if (/(^|[\s_-])(success|sucesso)([\s_-]|$)/.test(cls) || /\b(sucesso|salv[oa]s? com|concluíd[oa]|enviad[oa] com)\b/i.test(text)) return 'success';
      return 'info';
    };
    const presentationOf = (el, role, field) => {
      const cls = classText(el).toLowerCase();
      if (role === 'dialog' || role === 'alertdialog' || el.tagName === 'DIALOG') return 'dialog';
      if (/toast|snackbar/.test(cls)) return 'toast';
      if (field) return 'inline';
      let node = el;
      while (node && node !== document.body) { if (['fixed', 'sticky'].includes(getComputedStyle(node).position)) return 'toast'; node = node.parentElement; }
      return el.getBoundingClientRect().width >= innerWidth * 0.6 ? 'banner' : 'page';
    };
    const items = []; let n = 0;
    for (const el of outer) {
      if (items.length >= max) break;
      const role = el.getAttribute('role') ?? (el.tagName === 'OUTPUT' ? 'status' : el.tagName === 'DIALOG' ? 'dialog' : null);
      const hidden = masked(el);
      const text = hidden ? '' : clip(el.innerText ?? el.textContent);
      if (!text && role !== 'progressbar' && el.getAttribute('aria-busy') !== 'true' && !/spinner|loading|skeleton/i.test(classText(el))) continue;
      const field = nearestField(el);
      const kind = kindOf(el, text, role, field);
      const s = getComputedStyle(el);
      const fb = field ? field.field.getBoundingClientRect() : null; const mb = el.getBoundingClientRect();
      const distance = fb ? Math.round(Math.max(0, Math.max(fb.top, mb.top) - Math.min(fb.bottom, mb.bottom), Math.max(fb.left, mb.left) - Math.min(fb.right, mb.right))) : null;
      items.push({id: 'm' + (++n), kind, presentation: presentationOf(el, role, field), role, live: el.getAttribute('aria-live') ?? (['alert', 'alertdialog'].includes(role) ? 'assertive' : role === 'status' ? 'polite' : null),
        text, masked: hidden, selector: selectorOf(el), box: box(el),
        actions: hidden ? [] : [...el.querySelectorAll('button,a[href],[role=button]')].filter(visible).map(a => clip(a.innerText || a.getAttribute('aria-label') || '', 60)).filter(Boolean).slice(0, 6),
        hasIcon: Boolean(el.querySelector('svg,img,i,[class*=icon]')),
        field: field ? {selector: selectorOf(field.field), name: masked(field.field) ? '' : fieldName(field.field), invalidMarked: isInvalid(field.field), association: field.association, distance} : null,
        styles: {color: s.color, 'background-color': s.backgroundColor, 'font-weight': s.fontWeight, 'text-transform': s.textTransform}});
    }
    const covered = new Set(items.filter(m => m.field).map(m => m.field.selector));
    const invalidFields = invalid.map(f => ({selector: selectorOf(f), name: masked(f) ? '' : fieldName(f), box: box(f),
      borderColor: getComputedStyle(f).borderColor, hasMessage: covered.has(selectorOf(f))}));
    return {items, invalidFields};
  }, {maskSelectors, max});
}

export function summarizeMessages(records) {
  const byKind = {}; let total = 0; let invalidFieldsWithoutMessage = 0;
  for (const r of records) {
    for (const m of r?.items ?? []) { byKind[m.kind] = (byKind[m.kind] ?? 0) + 1; total++; }
    invalidFieldsWithoutMessage += (r?.invalidFields ?? []).filter(f => !f.hasMessage).length;
  }
  return {total, byKind, invalidFieldsWithoutMessage};
}

// Padrões textuais. Cada padrão é observável no texto e não depende de julgamento sobre a pessoa.
const TECHNICAL = [/\b(erro|error|código|code|status)\s*:?\s*[45]\d{2}\b/i, /\b[45]\d{2}\s*[-:]?\s*(bad request|unauthorized|forbidden|not found|internal server error|unprocessable)/i,
  /\b\w*(exception|stacktrace|stack trace)\b/i, /\b(null|undefined|NaN|\[object Object\])\b/, /\bORA-\d{4,5}\b/, /\bSQLSTATE\b/i, /\berrno\b/i, /\bat [\w$.]+\([^)]*:\d+/,
  /\b(0x[0-9a-f]{4,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i];
const GENERIC = /^(ops[!.,]*\s*)?(ocorreu um erro( inesperado| desconhecido)?|erro( inesperado| desconhecido| interno)?|algo deu errado|falha na (operação|requisição|solicitação)|não foi possível (concluir|completar|processar) (a|sua) (operação|solicitação|requisição)|something went wrong|an error (has )?occurred|unknown error|error)[.!]?(\s*tente novamente( mais tarde)?[.!]?)?$/i;
const BLAME = /\b(você (errou|digitou errado|inseriu .* inválid)|usuário inválido|entrada (inválida|ilegal)|ilegal|proibido|operação não permitida|dados? incorret[oa]s?|valor inválido|campo inválido|formato inválido|inválido)\b/i;
const SHOUT = /(\b[A-ZÀ-Ý]{3,}\b[\s,.!]+){2,}\b[A-ZÀ-Ý]{3,}\b|!{2,}/;
const GENERIC_ACTIONS = /^(sim|não|nao|ok|cancelar|yes|no|confirmar)$/i;
const VAGUE_CONFIRM = /^(atenção[!.:]?\s*)?(tem certeza|deseja (realmente )?(continuar|prosseguir)|confirma( a operação)?|você tem certeza)[^.?!]{0,40}\?$/i;

const finding = (base, m, rule, extra) => {
  const g = extra.guidelines.map(id => MESSAGE_GUIDELINES[id]);
  return {...base, category: 'message', rule, status: 'needs-review', severity: extra.severity ?? 'moderate', title: extra.title,
    selector: m.selector, actual: m.text ? `"${m.text}"` : extra.actual, expected: g.map(x => x.text).join(' '),
    impact: extra.impact, recommendation: extra.recommendation, reference: g[0].source.url,
    messageKind: m.kind, messagePresentation: m.presentation, messageGuidelines: extra.guidelines, heuristic: g[0].heuristic,
    changeHint: extra.changeHint ?? ['Content'], evidence: {method: 'message-inventory', messageId: m.id}};
};

export function lintMessages(record, base) {
  const out = [];
  for (const m of record?.items ?? []) {
    if (m.masked || !m.text) continue;
    const errorish = ['error', 'warning'].includes(m.kind);
    if (errorish && TECHNICAL.some(r => r.test(m.text))) out.push(finding(base, m, 'message-technical-code', {guidelines: ['E-C1'],
      title: 'Mensagem com código ou termo técnico', impact: 'A pessoa pode não entender o que aconteceu nem o que fazer, porque o texto foi escrito para quem desenvolve o sistema.',
      recommendation: 'Reescrever em linguagem do usuário, dizendo o que aconteceu e como resolver. Manter o código técnico apenas em detalhe secundário para o suporte, se for necessário.'}));
    if (errorish && GENERIC.test(m.text)) out.push(finding(base, m, 'message-generic', {guidelines: ['E-C2', 'E-C3'],
      title: 'Mensagem genérica, sem causa e sem orientação', impact: 'A pessoa sabe que algo falhou, mas não sabe a causa nem o próximo passo, e tende a repetir a ação ou pedir ajuda.',
      recommendation: 'Informar a causa provável com precisão e uma ação concreta para resolver, como corrigir um campo, tentar de novo em outro momento ou acionar um canal de ajuda.'}));
    if (errorish && BLAME.test(m.text)) out.push(finding(base, m, 'message-blame-or-negative', {guidelines: ['E-C4'], severity: 'minor',
      title: 'Mensagem com termo que culpa a pessoa ou soa como reprovação', impact: 'Termos como inválido, ilegal ou incorreto descrevem a pessoa como causa do erro e não indicam o formato esperado.',
      recommendation: 'Descrever o que o sistema espera, como "Informe a data no formato DD/MM/AAAA", em vez de rotular a entrada.'}));
    if (SHOUT.test(m.text)) out.push(finding(base, m, 'message-shouting', {guidelines: ['E-C4'], severity: 'minor',
      title: 'Mensagem em caixa alta ou com exclamações repetidas', impact: 'Texto em caixa alta e exclamações repetidas aumentam a sensação de alarme e dificultam a leitura.',
      recommendation: 'Usar caixa normal de frase e pontuação simples. A ênfase vem do componente de alerta do design system.'}));
    if (m.kind === 'error' && m.presentation === 'toast') out.push(finding(base, m, 'message-error-in-toast', {guidelines: ['N-2', 'E-V3'],
      title: 'Erro exibido em notificação temporária', impact: 'Notificação que some sozinha pode desaparecer antes da leitura e fica longe do ponto em que a pessoa precisa corrigir o problema.',
      recommendation: 'Exibir o erro junto ao elemento afetado ou em mensagem persistente que só sai quando a pessoa a dispensa ou corrige o problema.', changeHint: ['JavaScript', 'Design-system']}));
    if (m.kind === 'confirmation' && m.actions.length && m.actions.every(a => GENERIC_ACTIONS.test(a))) out.push(finding(base, m, 'message-confirmation-generic-actions', {guidelines: ['C-3'], severity: 'minor',
      title: 'Diálogo de confirmação com botões genéricos', impact: 'Botões Sim, Não ou OK obrigam a pessoa a reler a pergunta para saber o efeito de cada escolha.',
      recommendation: 'Rotular cada botão com a ação que ele executa, como "Excluir meta" e "Manter meta".', changeHint: ['Content']}));
    if (m.kind === 'confirmation' && VAGUE_CONFIRM.test(m.text.replace(/\s*(sim|não|ok|cancelar|confirmar)\s*/gi, ' ').trim())) out.push(finding(base, m, 'message-confirmation-vague', {guidelines: ['C-2'], severity: 'minor',
      title: 'Diálogo de confirmação que não diz o que será feito', impact: 'A pessoa confirma sem saber qual item será afetado nem se a ação tem volta, e passa a confirmar por hábito.',
      recommendation: 'Escrever no diálogo a ação e o objeto, como "Excluir a meta Vendas 2027? A exclusão não pode ser desfeita."'}));
    if (m.kind === 'empty' && (record.items ?? []).some(o => o.kind === 'loading')) out.push(finding(base, m, 'message-empty-while-loading', {guidelines: ['V-1', 'V-4'],
      title: 'Estado vazio exibido junto com indicador de carregamento', impact: 'A pessoa pode concluir que não há dados quando o conteúdo ainda está carregando.',
      recommendation: 'Exibir só o indicador de progresso enquanto o carregamento durar e mostrar o estado vazio apenas quando o processo terminar sem resultado.', changeHint: ['JavaScript']}));
    if (m.kind === 'empty' && !m.actions.length) out.push(finding(base, m, 'message-empty-without-path', {guidelines: ['V-3'], severity: 'minor',
      title: 'Estado vazio sem caminho para a próxima ação', impact: 'A pessoa vê que não há dados, mas a tela não indica como criar o primeiro item, ajustar o filtro ou onde buscar o conteúdo.',
      recommendation: 'Incluir no estado vazio a explicação do motivo e um botão ou link para a ação principal, como criar item ou limpar filtros.', changeHint: ['Content', 'HTML-structure']}));
  }
  for (const f of record?.invalidFields ?? []) if (!f.hasMessage) out.push({...base, category: 'message', rule: 'message-field-without-text', status: 'needs-review', severity: 'serious',
    title: 'Campo marcado com erro sem mensagem textual associada', selector: f.selector, actual: `Campo "${f.name || f.selector}" em estado inválido sem texto de erro próximo ou associado.`,
    expected: [MESSAGE_GUIDELINES['E-V2'].text, MESSAGE_GUIDELINES['E-V1'].text].join(' '),
    impact: 'Se o único sinal for a cor ou um ícone, a pessoa pode não perceber o erro ou não saber o que corrigir.',
    recommendation: 'Exibir o texto do erro junto ao campo, dizendo o que é esperado, e associá-lo ao campo por aria-describedby.',
    reference: MESSAGE_GUIDELINES['E-V2'].source.url, messageKind: 'error', messagePresentation: 'inline', messageGuidelines: ['E-V2', 'E-V1'], heuristic: 9,
    changeHint: ['Content', 'HTML-attributes'], evidence: {method: 'message-inventory', field: f.selector}});
  return out;
}
