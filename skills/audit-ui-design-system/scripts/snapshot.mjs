// Retrato do DOM visível por captura: elementos de interesse com papel, nome, caixa (coordenadas de página) e estilos computados.
export const SNAPSHOT_ROLES = ['button', 'link', 'textbox', 'combobox', 'checkbox', 'radio', 'tab', 'heading', 'table', 'columnheader', 'status', 'alert', 'tag', 'img'];
export const SNAPSHOT_STYLES = ['color', 'background-color', 'border-color', 'border-width', 'border-radius', 'font-family', 'font-size', 'font-weight', 'line-height',
  'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'height', 'text-transform', 'display'];
// Elemento dentro de maskSelectors fica sem nome e sem texto. Seletor que não é CSS válido esvazia todos, por segurança.
export async function collectSnapshot(page, {maxPerRole = 300, identityAttribute = null, maskSelectors = []} = {}) {
  return page.evaluate(({maxPerRole, identityAttribute, styleProps, maskSelectors}) => {
    const masked = el => maskSelectors.some(m => { try {return Boolean(el.closest(m));} catch {return true;} });
    const clip = value => (value ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
    const roleOf = el => {
      const tag = el.tagName.toLowerCase(); const explicit = el.getAttribute('role')?.split(/\s+/)[0];
      const type = (el.getAttribute('type') ?? 'text').toLowerCase();
      let role = explicit;
      if (!role) {
        if (tag === 'button' || (tag === 'input' && ['button', 'submit', 'reset', 'image'].includes(type))) role = 'button';
        else if (tag === 'a' && el.hasAttribute('href')) role = 'link';
        else if (tag === 'select') role = 'combobox';
        else if (tag === 'textarea' || (tag === 'input' && ['text', 'email', 'password', 'search', 'tel', 'url', 'number'].includes(type))) role = 'textbox';
        else if (tag === 'input' && type === 'checkbox') role = 'checkbox';
        else if (tag === 'input' && type === 'radio') role = 'radio';
        else if (/^h[1-6]$/.test(tag)) role = 'heading';
        else if (tag === 'table') role = 'table';
        else if (tag === 'th') role = 'columnheader';
        else if (tag === 'output') role = 'status';
        else if (tag === 'img') role = 'img';
      }
      if (role === 'searchbox') role = 'textbox';
      if (role && ['button', 'link', 'textbox', 'combobox', 'checkbox', 'radio', 'tab', 'heading', 'table', 'columnheader', 'status', 'alert', 'img'].includes(role)) return role;
      const text = clip(el.textContent);
      // tag, badge ou chip como palavra inteira da classe (delimitada por início, fim, - ou _), nunca em <label> nem com classe label.
      const classes = [...el.classList];
      if (text && text.length <= 30 && tag !== 'label' && !classes.some(c => /label/i.test(c)) && classes.some(c => /(^|[-_])(tag|badge|chip)([-_]|$)/i.test(c))) return 'tag';
      return null;
    };
    const visible = el => {
      const r = el.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false;
      const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none';
    };
    const nameOf = el => {
      const labelledby = el.getAttribute('aria-labelledby');
      const byRef = labelledby ? labelledby.split(/\s+/).map(id => document.getElementById(id)?.textContent ?? '').join(' ') : '';
      const labels = el.labels ? [...el.labels].map(l => l.textContent).join(' ') : '';
      return clip(el.getAttribute('aria-label') || byRef || labels || el.getAttribute('alt') || el.getAttribute('title') || (el.tagName === 'INPUT' && ['button', 'submit', 'reset'].includes(el.type) ? el.value : '') || el.getAttribute('placeholder') || el.textContent);
    };
    const unique = sel => { try {return document.querySelectorAll(sel).length === 1;} catch {return false;} };
    const selectorOf = el => {
      if (el.id && unique('#' + CSS.escape(el.id))) return '#' + CSS.escape(el.id);
      const tag = el.tagName.toLowerCase();
      for (const attr of ['data-testid', 'name']) {
        const value = el.getAttribute(attr);
        if (value) {const sel = `${tag}[${attr}="${CSS.escape(value)}"]`; if (unique(sel)) return sel;}
      }
      const parts = []; let node = el;
      while (node && node.nodeType === 1 && node !== document.documentElement) {
        if (node.id && unique('#' + CSS.escape(node.id))) {parts.unshift('#' + CSS.escape(node.id)); break;}
        const name = node.tagName.toLowerCase();
        const same = [...node.parentElement.children].filter(c => c.tagName === node.tagName);
        parts.unshift(same.length > 1 ? `${name}:nth-of-type(${same.indexOf(node) + 1})` : name);
        node = node.parentElement;
      }
      const sel = parts[0].startsWith('#') ? parts.join(' > ') : 'html > ' + parts.join(' > ');
      return sel;
    };
    const groups = new Map();
    for (const el of document.body.querySelectorAll('*')) {
      const role = roleOf(el); if (!role || !visible(el)) continue;
      if (!groups.has(role)) groups.set(role, []);
      groups.get(role).push(el);
    }
    const elements = []; const truncated = []; let n = 0;
    for (const [role, list] of groups) {
      if (list.length > maxPerRole) truncated.push({role, total: list.length});
      for (const el of list.slice(0, maxPerRole)) {
        const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
        const styles = {}; for (const p of styleProps) styles[p] = cs.getPropertyValue(p);
        const hidden = masked(el);
        elements.push({id: 'e' + (++n), role, tag: el.tagName.toLowerCase(), name: hidden ? '' : nameOf(el), text: hidden ? '' : clip(el.textContent), selector: selectorOf(el),
          classes: [...el.classList], dsComponent: identityAttribute ? el.closest(`[${identityAttribute}]`)?.getAttribute(identityAttribute) ?? null : null,
          box: {x: Math.round((r.x + scrollX) * 10) / 10, y: Math.round((r.y + scrollY) * 10) / 10, width: Math.round(r.width * 10) / 10, height: Math.round(r.height * 10) / 10}, styles});
      }
    }
    return {url: location.href, elements, truncated};
  }, {maxPerRole, identityAttribute, styleProps: SNAPSHOT_STYLES, maskSelectors});
}
