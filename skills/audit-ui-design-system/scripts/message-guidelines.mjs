// Catálogo das diretrizes de mensagem do Nielsen Norman Group usadas pela verificação automática, pelo parecer e pela rubrica.
// O texto de cada diretriz é paráfrase em português. A fonte original fica em `source`, e o roteiro completo em references/mensagens.md.
const SRC = {
  errors: {title: 'Error-Message Guidelines (Neusesser e Sunwall, 2023)', url: 'https://www.nngroup.com/articles/error-message-guidelines/'},
  rubric: {title: 'An Error Messages Scoring Rubric (Neusesser e Sunwall, 2023)', url: 'https://www.nngroup.com/articles/error-messages-scoring-rubric/'},
  hostile: {title: 'Hostile Patterns in Error Messages (Kaplan, 2022)', url: 'https://www.nngroup.com/articles/hostile-error-messages/'},
  forms: {title: '10 Design Guidelines for Reporting Errors in Forms (Krause, 2019)', url: 'https://www.nngroup.com/articles/errors-forms-design-guidelines/'},
  ivn: {title: 'Indicators, Validations, and Notifications (Flaherty, 2024)', url: 'https://www.nngroup.com/articles/indicators-validations-notifications/'},
  confirm: {title: 'Confirmation Dialogs Can Prevent User Errors, If Not Overused (Nielsen, 2018)', url: 'https://www.nngroup.com/articles/confirmation-dialog/'},
  modal: {title: 'Modal & Nonmodal Dialogs: When (& When Not) to Use Them (Fessenden, 2017)', url: 'https://www.nngroup.com/articles/modal-nonmodal-dialog/'},
  empty: {title: 'Designing Empty States in Complex Applications: 3 Guidelines (Kaplan, 2021)', url: 'https://www.nngroup.com/articles/empty-state-interface-design/'},
  status: {title: 'Visibility of System Status (Harley, 2018)', url: 'https://www.nngroup.com/articles/visibility-system-status/'}
};
export const MESSAGE_SOURCES = SRC;
const g = (group, heuristic, source, text) => ({group, heuristic, source: SRC[source], text});
export const MESSAGE_GUIDELINE_GROUPS = {
  'erro-visibilidade': 'Mensagem de erro: visibilidade',
  'erro-comunicacao': 'Mensagem de erro: comunicação',
  'erro-eficiencia': 'Mensagem de erro: eficiência',
  formulario: 'Erro em formulário',
  notificacao: 'Validação, notificação e sucesso',
  confirmacao: 'Diálogo de confirmação',
  vazio: 'Estado vazio e carregamento'
};
export const MESSAGE_GUIDELINES = {
  // As 12 diretrizes de mensagem de erro, na ordem do artigo e da rubrica.
  'E-V1': g('erro-visibilidade', 9, 'errors', 'A mensagem de erro aparece perto da origem do erro, sem exigir interação extra para ser vista.'),
  'E-V2': g('erro-visibilidade', 9, 'errors', 'O erro usa indicadores perceptíveis e redundantes, como texto, ícone, borda e fundo, e nunca depende só da cor ou de animação.'),
  'E-V3': g('erro-visibilidade', 9, 'errors', 'A forma de exibir o erro é proporcional ao impacto: diálogo modal só para decisão de consequência, e faixa, notificação ou rótulo para o que é passivo. Aviso não tem a aparência de erro.'),
  'E-V4': g('erro-visibilidade', 9, 'errors', 'O erro só aparece depois que a pessoa forneceu a entrada de propósito, e nunca enquanto ela ainda explora ou preenche o campo.'),
  'E-C1': g('erro-comunicacao', 9, 'errors', 'A mensagem usa linguagem legível por pessoas, sem jargão de implementação, e o código de erro fica minimizado ou só aparece a pedido.'),
  'E-C2': g('erro-comunicacao', 9, 'errors', 'A mensagem descreve o problema de forma concisa e precisa, com o essencial no início, sem frases genéricas como "ocorreu um erro".'),
  'E-C3': g('erro-comunicacao', 9, 'errors', 'A mensagem oferece orientação construtiva, suficiente para resolver o problema com pouco esforço.'),
  'E-C4': g('erro-comunicacao', 9, 'errors', 'A mensagem tem tom positivo, atribui a responsabilidade ao sistema e não culpa a pessoa, evitando termos como inválido, ilegal ou incorreto e evitando humor.'),
  'E-E1': g('erro-eficiencia', 5, 'errors', 'A interface previne os erros mais prováveis, avisando antes que a pessoa os cometa.'),
  'E-E2': g('erro-eficiencia', 9, 'errors', 'Depois do erro, a entrada original é preservada, mesmo incorreta, para que a pessoa a corrija em vez de refazer.'),
  'E-E3': g('erro-eficiencia', 9, 'errors', 'A interface reduz o esforço de correção, oferecendo uma correção provável para escolher ou a opção de dispensar um aviso.'),
  'E-E4': g('erro-eficiencia', 10, 'errors', 'A mensagem ensina de forma breve como o sistema funciona, com ao menos um recurso de ajuda contextual de acesso imediato.'),
  // Erro em formulário.
  'F-1': g('formulario', 9, 'forms', 'O resumo de erros no topo do formulário não é a única indicação: cada campo com erro tem a mensagem ao lado.'),
  'F-2': g('formulario', 9, 'forms', 'O erro não é comunicado por dica flutuante (tooltip) que só aparece ao passar o mouse sobre um ícone.'),
  'F-3': g('formulario', 5, 'hostile', 'Restrições do campo, como formato e tamanho, são informadas antes do preenchimento, e não só depois do erro.'),
  // Validação, notificação e sucesso.
  'N-1': g('notificacao', 9, 'ivn', 'A validação trata da entrada da pessoa, aparece junto ao campo validado e diz como corrigir, e não só o que está errado.'),
  'N-2': g('notificacao', 1, 'ivn', 'O nível de interrupção corresponde à importância: notificação passiva não bloqueia, informação essencial não depende de notificação passiva, e erro não é exibido em notificação temporária.'),
  'N-3': g('notificacao', 8, 'hostile', 'Visual de erro, como texto vermelho e símbolo de alerta, fica reservado a mensagens críticas que interrompem o trabalho.'),
  'N-4': g('notificacao', 1, 'status', 'O resultado de cada ação é informado de imediato, dizendo se ela foi concluída.'),
  'N-5': g('notificacao', 1, 'ivn', 'A notificação tem contexto suficiente para ser entendida sozinha, sem que a pessoa precise lembrar o que a provocou.'),
  'N-6': g('notificacao', 3, 'modal', 'Diálogo modal fica reservado a avisos que evitam erro crítico ou a informação essencial para continuar, e não interrompe a tarefa com conteúdo não essencial.'),
  // Diálogo de confirmação.
  'C-1': g('confirmacao', 5, 'confirm', 'A confirmação é usada antes de ações de consequência séria, como destruir trabalho, gerar custo ou algo irreversível, e não em ações rotineiras.'),
  'C-2': g('confirmacao', 5, 'confirm', 'O diálogo é específico e descreve, em termos da pessoa, o que a ação vai fazer, em vez de perguntar "Tem certeza?".'),
  'C-3': g('confirmacao', 5, 'confirm', 'Os botões resumem o resultado, como "Excluir meta" e "Manter meta", em vez de Sim e Não.'),
  'C-4': g('confirmacao', 3, 'confirm', 'Quando a ação pode ser desfeita, desfazer é oferecido, e a confirmação fica para o que não tem volta.'),
  'C-5': g('confirmacao', 5, 'confirm', 'O diálogo não traz a opção de confirmar como padrão, e de preferência não tem botão padrão.'),
  // Estado vazio e carregamento.
  'V-1': g('vazio', 1, 'empty', 'O estado vazio informa o status do sistema, dizendo por que não há conteúdo, e não mostra "nenhum registro" enquanto o conteúdo ainda carrega.'),
  'V-2': g('vazio', 10, 'empty', 'O estado vazio traz uma pista de aprendizagem: o que apareceria ali e como preencher a área.'),
  'V-3': g('vazio', 7, 'empty', 'O estado vazio oferece caminho direto para a tarefa que preenche a área, com botão ou link, e não só uma instrução vaga.'),
  'V-4': g('vazio', 1, 'empty', 'Enquanto um processo está em andamento, a tela mostra indicador de progresso.')
};
export const isGuideline = id => Object.hasOwn(MESSAGE_GUIDELINES, id);

// Rubrica de pontuação de mensagens de erro: 12 diretrizes, nota de 1 a 4 com meio ponto, média convertida em conceito.
export const RUBRIC_ITEMS = ['E-V1', 'E-V2', 'E-V3', 'E-V4', 'E-C1', 'E-C2', 'E-C3', 'E-C4', 'E-E1', 'E-E2', 'E-E3', 'E-E4'];
export const RUBRIC_LEVELS = {4: 'Excelente', 3: 'Bom', 2: 'Regular', 1: 'Ruim'};
export const RUBRIC_GRADES = [
  {grade: 'A', min: 3.3, text: 'Experiência de alto nível em todas as dimensões.'},
  {grade: 'B', min: 2.5, text: 'Ao menos uma dimensão está atrás das demais.'},
  {grade: 'C', min: 1.6, text: 'Priorização fraca, em geral por notas baixas de eficiência.'},
  {grade: 'D', min: 0, text: 'Deficiências significativas, possivelmente de origem sistêmica.'}
];
export function gradeOf(average) {
  const rounded = Math.round(average * 10) / 10;
  return RUBRIC_GRADES.find(g => rounded >= g.min);
}
