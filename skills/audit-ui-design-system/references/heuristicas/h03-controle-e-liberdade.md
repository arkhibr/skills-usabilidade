# Heurística 3: controle e liberdade do usuário

Nome original: *User control and freedom*. Roteiro de avaliação para quem escreve o parecer a partir das capturas, do retrato do DOM e do código.

## O que a heurística pede

A pessoa escolhe caminhos por engano com frequência e precisa de uma saída clara para deixar o estado indesejado sem percorrer um caminho longo. Cancelar, voltar, desfazer e fechar são os mecanismos esperados.

A avaliação verifica, em cada tela e em cada passo de jornada, se existe saída visível e se a saída preserva o trabalho já feito quando isso faz sentido.

## O que observar na tela

- Formulários sem botão de cancelar ou sem caminho de volta para a lista de origem.
- Modais sem botão de fechar visível, sem fechamento pela tecla Esc ou que só fecham com a confirmação.
- Assistentes de vários passos sem opção de voltar ao passo anterior.
- Ações em massa ou de exclusão sem opção de desfazer logo depois.

## O que conferir no código

- Se o modal trata a tecla Esc e devolve o foco ao controle que o abriu.
- Se o botão de voltar do navegador leva à tela anterior ou perde o estado da lista, como filtros e página.
- Se existe rotina de desfazer ou de exclusão lógica que a interface deixou de oferecer.

## Evidência a registrar

- Captura do estado em que a pessoa fica sem saída, com o seletor do contêiner (formulário ou modal).
- Passos de jornada que mostram o caminho necessário para sair.
- Trecho de código que confirma a ausência do tratamento de Esc ou de cancelamento, quando lido.

## Interpretações equivocadas comuns

- Exigir desfazer para toda ação. Ações com confirmação explícita e baixo custo de repetição dispensam o mecanismo.
- Concluir que não existe saída porque o botão de cancelar ficou fora da área visível da captura. A captura cobre a página inteira, e o retrato do DOM lista os botões existentes.
- Tratar como falta de controle um bloqueio intencional por regra de negócio, como etapa de aprovação que não pode ser revertida pelo perfil avaliado.

## Exemplo de achado bem escrito

Achado sobre o formulário de edição de meta de um sistema de gestão de metas fictício.

```json
[
  {
    "title": "Edição de meta sem opção de cancelar ou voltar à lista",
    "heuristic": 3,
    "usabilitySeverity": "medio",
    "screen": "meta-edicao",
    "state": "inicial",
    "profile": "colaborador",
    "viewport": "1366x768",
    "region": {"x": 240, "y": 180, "width": 880, "height": 520},
    "observed": "O formulário form#form-meta tem apenas o botão Salvar meta. O retrato do DOM não lista botão ou link de cancelar, e a trilha de navegação no topo da página não tem link para a lista de metas.",
    "interpretation": "A pessoa do perfil colaborador que abriu a meta errada precisa usar o botão de voltar do navegador e pode perder o filtro aplicado na lista ou ficar em dúvida se as alterações foram descartadas.",
    "heuristicRationale": "A heurística 3 pede uma saída clara de um estado escolhido por engano. O formulário só oferece a ação de salvar.",
    "alternatives": [
      "O sistema pode descartar alterações automaticamente ao sair, e a pessoa pode já conhecer esse comportamento.",
      "A trilha de navegação pode ser exibida apenas para outros perfis de acesso."
    ],
    "proposal": "Incluir o botão secundário Cancelar do design system ao lado de Salvar meta, retornando à lista com o filtro preservado.",
    "validation": "Em teste com usuários, pedir que a pessoa abra uma meta, desista da edição e volte à lista, observando o caminho escolhido e o tempo gasto.",
    "expectedBehavior": "a pessoa que desiste da edição volta à lista pelo botão Cancelar, com o filtro aplicado preservado",
    "learning": "Controle e liberdade dependem de saídas visíveis. Quem entra por engano em uma tela precisa sair sem medo de perder trabalho, e a saída precisa estar ao lado da ação principal. Ver references/heuristicas/h03-controle-e-liberdade.md.",
    "changeTypes": ["HTML-structure"]
  }
]
```

## Para estudar

- Nielsen, J. (1994). *Enhancing the explanatory power of usability heuristics*. Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI '94), p. 152-158. https://doi.org/10.1145/191666.191729
- Nielsen Norman Group. *User Control and Freedom (Usability Heuristic #3)*. https://www.nngroup.com/articles/user-control-and-freedom/
