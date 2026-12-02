export const LANES = ['user-validation', 'untraced', 'simple', 'design-decision'];
export const LANE_LABELS = {'user-validation': 'Hipóteses para testar', untraced: 'Sem origem no código', simple: 'Correções rápidas', 'design-decision': 'Decisões de design'};
// Ordem de exibição (barra e resumo). LANES acima é a precedência de atribuição e não muda.
export const LANE_DISPLAY = ['simple', 'design-decision', 'user-validation', 'untraced'];
const SIMPLE_TYPES = ['CSS', 'HTML-attributes', 'Content'];
export function assignLane(finding) {
  if (finding.status === 'hypothesis') return 'user-validation';
  if (!finding.sourceLocation) return 'untraced';
  const types = finding.change?.types ?? [];
  if (finding.status === 'confirmed' && finding.change?.level === 'low' && types.length && types.every(t => SIMPLE_TYPES.includes(t))) return 'simple';
  return 'design-decision';
}
