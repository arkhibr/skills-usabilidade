// Rótulos em português dos valores gravados no audit.json, compartilhados pelo summary.md e pelo relatório HTML.
import {LANE_LABELS} from './lanes.mjs';
import {MESSAGE_GUIDELINES, MESSAGE_GUIDELINE_GROUPS} from './message-guidelines.mjs';
export const LABELS = {
  lane: LANE_LABELS,
  heuristic: {1: 'Visibilidade do estado do sistema', 2: 'Correspondência entre o sistema e o mundo real', 3: 'Controle e liberdade do usuário', 4: 'Consistência e padrões', 5: 'Prevenção de erros',
    6: 'Reconhecer em vez de lembrar', 7: 'Flexibilidade e eficiência de uso', 8: 'Estética e design minimalista', 9: 'Ajuda para reconhecer, diagnosticar e corrigir erros', 10: 'Ajuda e documentação'},
  heuristicShort: {1: 'Visibilidade do status', 2: 'Linguagem do usuário', 3: 'Controle e liberdade', 4: 'Consistência e padrões', 5: 'Prevenção de erros', 6: 'Reconhecer sem memorizar', 7: 'Eficiência de uso', 8: 'Design minimalista', 9: 'Recuperação de erros', 10: 'Ajuda e documentação'},
  severity: {critical: 'Crítica', serious: 'Alta', moderate: 'Moderada', minor: 'Baixa'},
  usabilitySeverity: {critico: 'Crítica', alto: 'Alta', medio: 'Média', baixo: 'Baixa'},
  status: {confirmed: 'Confirmada', 'needs-review': 'Para revisão', hypothesis: 'Hipótese', observation: 'Observação'},
  run: {evaluated: 'Avaliado', failed: 'Falhou', 'partial-state': 'Estado parcial', 'not-run': 'Não executado'},
  kind: {CSS: 'CSS', 'HTML-attributes': 'atributo HTML', 'HTML-semantics': 'semântica HTML', 'HTML-structure': 'estrutura HTML', Content: 'conteúdo', JavaScript: 'JavaScript', 'Design-system': 'design system'},
  level: {low: 'baixa', medium: 'média', high: 'alta', indeterminate: 'indeterminada', unverified: 'não verificada'},
  messageKind: {error: 'Erro', warning: 'Aviso', success: 'Sucesso', info: 'Informação', confirmation: 'Confirmação', empty: 'Estado vazio', loading: 'Carregamento'},
  messagePresentation: {inline: 'junto ao campo', toast: 'notificação flutuante', banner: 'faixa', dialog: 'diálogo', page: 'no corpo da página'},
  messageGuideline: Object.fromEntries(Object.entries(MESSAGE_GUIDELINES).map(([id, g]) => [id, {text: g.text, group: MESSAGE_GUIDELINE_GROUPS[g.group], source: g.source.title}])),
  scope: {'global-token': 'token global', 'shared-component': 'componente compartilhado', local: 'local', estimate: 'estimativa', unverified: 'não verificado'}
};
// Rótulo do valor no grupo, ou o próprio valor quando não houver rótulo.
export const label = (group, value) => LABELS[group]?.[value] ?? value;
