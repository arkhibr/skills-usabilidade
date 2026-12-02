import {LANE_LABELS} from './lanes.mjs';

const NO_MODULE = 'Sem módulo';
// Remove a pontuação final de frase e, no meio da frase, baixa a inicial, exceto em sigla (duas primeiras letras maiúsculas).
const clean = text => String(text ?? '').trim().replace(/[\s.,;:!?…]+$/u, '');
const inline = text => { const t = clean(text); return /^\p{Lu}{2}/u.test(t) ? t : t.charAt(0).toLocaleLowerCase('pt-BR') + t.slice(1); };
const list = values => [...new Set(values.filter(Boolean))].join(', ') || '[LACUNA: não informado]';
// Roteiro de entrada do prompt de teste de usabilidade: as hipóteses vêm dos achados da faixa user-validation, agrupadas por módulo.
export function renderUserTestBrief(result, clientProfile = null) {
  const findings = (result.findings ?? []).filter(f => f.lane === 'user-validation');
  const head = '# Roteiro de entrada para o teste com usuários\n\nEntradas para o prompt de teste de usabilidade, geradas a partir da faixa "' + LANE_LABELS['user-validation'] + '" da avaliação heurística.\n';
  if (!findings.length) return head + '\nNão há hipóteses para teste com usuários nesta avaliação.\n';
  const moduleOf = new Map();
  for (const c of result.coverage ?? []) if (c.module && !moduleOf.has(c.screen)) moduleOf.set(c.screen, c.module);
  const groups = new Map();
  for (const f of findings) {const name = moduleOf.get(f.screen) ?? NO_MODULE; if (!groups.has(name)) groups.set(name, []); groups.get(name).push(f);}
  const blocks = [...groups].map(([name, items]) => {
    const title = name === NO_MODULE ? '## ' + NO_MODULE : typeof clientProfile?.userTestTemplate === 'string' ? clientProfile.userTestTemplate.replaceAll('{modulo}', name) : '## Módulo ' + name;
    const hypotheses = items.flatMap(f => ['- Se ' + inline(f.proposal) + ', então ' + (f.expectedBehavior ? inline(f.expectedBehavior) : '[LACUNA: comportamento esperado]') + ', porque ' + inline(f.interpretation) + '.',
      '  - Como validar: ' + (f.validation ? clean(f.validation) + '.' : '[LACUNA: forma de validar]')]);
    return [title, '', '**Objetivos do teste:**', '', ...items.map(f => '- Verificar ' + inline(f.title)), '', 'Hipóteses:', '', ...hypotheses, '',
      '**Telas e estados:** ' + list(items.map(f => f.screen + (f.state ? ' (' + f.state + ')' : ''))), '', '**Perfis envolvidos:** ' + list(items.map(f => f.profile)), '',
      '**Tempo da sessão:** [LACUNA: tempo da sessão]', '', '**Nível de conhecimento dos usuários:** [LACUNA: nível de conhecimento dos usuários]', ''].join('\n');
  });
  return head + '\n' + blocks.join('\n');
}
