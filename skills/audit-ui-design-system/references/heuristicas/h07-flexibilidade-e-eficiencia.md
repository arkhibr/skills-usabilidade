# Heurística 7: flexibilidade e eficiência de uso

Nome original: *Flexibility and efficiency of use*. Roteiro de avaliação para quem escreve o parecer a partir das capturas, do retrato do DOM e do código.

## O que a heurística pede

O sistema atende quem usa pela primeira vez e quem repete a mesma tarefa muitas vezes por dia. Atalhos, ações em lote, filtros salvos e valores padrão aceleram o trabalho frequente sem atrapalhar quem ainda está aprendendo.

A avaliação parte da frequência da tarefa no perfil avaliado e procura passos repetitivos que a tela obriga a fazer um a um.

## O que observar na tela

- Listas que exigem abrir cada item para executar uma ação comum, sem seleção múltipla.
- Filtros que precisam ser refeitos a cada visita.
- Formulários longos sem valores padrão para os campos que quase sempre recebem o mesmo valor.
- Ausência de navegação por teclado em tarefas de digitação intensa, como lançamento de resultados.

## O que conferir no código

- Se a API oferece operação em lote que a interface deixou de usar.
- Se a tabela do design system tem seleção múltipla e ações em lote disponíveis.
- Se a ordem de tabulação dos campos segue a ordem de preenchimento.

## Evidência a registrar

- Contagem de itens e de páginas visível na captura, que indica o volume da tarefa.
- Passos da jornada necessários para concluir a tarefa repetitiva, com as capturas de cada passo.
- Perfil avaliado e a frequência estimada da tarefa, com a fonte da estimativa.

## Interpretações equivocadas comuns

- Exigir atalhos em tarefas raras. O ganho de eficiência só existe quando a tarefa se repete.
- Afirmar quanto tempo a pessoa perde sem medição. Sem dado de uso, o achado descreve os passos e a validação propõe a medição.
- Propor personalização complexa quando um valor padrão bem escolhido resolve a maior parte dos casos.

## Exemplo de achado bem escrito

Achado sobre a lista de metas de um sistema de gestão de metas fictício.

```json
[
  {
    "title": "Aprovação de metas exige abrir cada meta individualmente",
    "heuristic": 7,
    "usabilitySeverity": "medio",
    "screen": "metas-lista",
    "state": "inicial",
    "profile": "gestor",
    "viewport": "1366x768",
    "region": {"selector": "#lista-metas"},
    "observed": "A lista mostra 20 metas por página e a paginação indica 1 de 6. As linhas não têm caixa de seleção e a única ação por linha é Editar. O botão Aprovar existe apenas dentro da tela de edição.",
    "interpretation": "A pessoa do perfil gestor que aprova as metas da equipe no início do ciclo precisa abrir cada meta, aprovar e voltar à lista, repetindo os mesmos passos para cada uma das metas pendentes.",
    "heuristicRationale": "A heurística 7 pede caminhos mais rápidos para tarefas frequentes. A aprovação acontece para todas as metas da equipe e a tela só oferece o caminho individual.",
    "alternatives": [
      "A aprovação individual pode ser exigência de auditoria para registrar a leitura de cada meta.",
      "Gestores podem ter poucas metas pendentes por ciclo, o que reduz o volume da tarefa."
    ],
    "proposal": "Incluir seleção múltipla e a ação Aprovar selecionadas na tabela do design system, mantendo a aprovação individual na tela de edição.",
    "validation": "Confirmar com Produto se a aprovação em lote é permitida pela regra de negócio e medir o número de metas aprovadas por gestor em um ciclo.",
    "expectedBehavior": "a pessoa do perfil gestor aprova as metas pendentes da equipe em uma única operação na lista",
    "learning": "Eficiência de uso trata de tarefas repetidas. Ações em lote e valores padrão reduzem passos para quem repete a tarefa e permanecem opcionais para quem prefere o caminho individual. Ver references/heuristicas/h07-flexibilidade-e-eficiencia.md.",
    "changeTypes": ["HTML-structure", "JavaScript", "Design-system"]
  }
]
```

## Para estudar

- Nielsen, J. (1994). *Enhancing the explanatory power of usability heuristics*. Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI '94), p. 152-158. https://doi.org/10.1145/191666.191729
- Nielsen Norman Group. *Flexibility and Efficiency of Use (Usability Heuristic #7)*. https://www.nngroup.com/articles/flexibility-efficiency-heuristic/
