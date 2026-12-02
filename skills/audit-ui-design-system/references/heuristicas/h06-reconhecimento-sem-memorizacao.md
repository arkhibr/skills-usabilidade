# Heurística 6: reconhecimento sem memorização

Nome original: *Recognition rather than recall*. Roteiro de avaliação para quem escreve o parecer a partir das capturas, do retrato do DOM e do código.

## O que a heurística pede

O sistema reduz a carga de memória deixando objetos, ações e opções visíveis. A pessoa reconhece a opção certa em uma lista com mais facilidade do que lembra um código ou um valor digitado de memória.

A avaliação procura pontos em que a tela exige que a pessoa traga informação de outra tela, de outro sistema ou de uma anotação pessoal.

## O que observar na tela

- Campos que pedem códigos, identificadores ou nomes exatos em texto livre, sem lista, busca ou sugestão.
- Instruções exibidas em uma etapa e necessárias em outra, sem continuar visíveis.
- Filtros e critérios aplicados que deixam de aparecer depois da busca, obrigando a pessoa a lembrar o que filtrou.
- Ícones sem rótulo cujo significado precisa ser memorizado.

## O que conferir no código

- Se existe serviço de busca ou lista de opções que a tela poderia consumir no lugar do texto livre.
- Se o componente de seleção com busca do design system está disponível para a tecnologia da tela.
- Se o estado dos filtros é mantido na URL ou no armazenamento da sessão.

## Evidência a registrar

- Captura do campo ou da etapa que depende de memória, com o seletor.
- Origem da informação que a pessoa precisa lembrar: outra tela, relatório externo ou documento.
- Papel do elemento no retrato do DOM, como `textbox` no lugar de `combobox`.

## Interpretações equivocadas comuns

- Propor lista para campos com milhares de opções sem busca. A lista longa também exige memória e precisa de busca ou agrupamento.
- Tratar como problema um campo de código usado por pessoas que trabalham o dia todo com esses códigos e digitam mais rápido do que escolheriam em uma lista. Esse caso pertence à heurística 7 e pede atalho com reconhecimento como alternativa.
- Confundir ícone sem rótulo com falha de acessibilidade. Esta heurística trata do significado visível, e o nome acessível ausente pertence a uma avaliação de acessibilidade separada.

## Exemplo de achado bem escrito

Achado sobre o formulário de edição de meta de um sistema de gestão de metas fictício.

```json
[
  {
    "title": "Meta superior informada por código digitado de memória",
    "heuristic": 6,
    "usabilitySeverity": "medio",
    "screen": "meta-edicao",
    "state": "inicial",
    "profile": "colaborador",
    "viewport": "1366x768",
    "region": {"selector": "#meta-superior"},
    "observed": "O campo #meta-superior tem papel textbox no retrato do DOM e o rótulo Informe o código da meta superior. A tela não exibe lista, busca ou o nome da meta correspondente ao código digitado.",
    "interpretation": "A pessoa do perfil colaborador precisa consultar o código em outra tela ou com o gestor antes de vincular a meta, e pode vincular a meta errada sem perceber, porque o nome não aparece após a digitação.",
    "heuristicRationale": "A heurística 6 pede que a pessoa reconheça a opção na tela. O campo exige lembrar um código que a própria tela não mostra.",
    "alternatives": [
      "Colaboradores podem receber o código da meta superior por escrito no início do ciclo e já tê-lo à mão.",
      "O sistema pode validar o código no servidor e exibir o nome apenas após salvar."
    ],
    "proposal": "Trocar o campo por seleção com busca do design system, listando as metas superiores disponíveis para a pessoa pelo nome e pelo código.",
    "validation": "Em teste com usuários, pedir que a pessoa vincule uma meta a uma meta superior indicada pelo nome e registrar se ela precisa sair da tela para descobrir o código.",
    "expectedBehavior": "a pessoa vincula a meta superior pelo nome, sem sair da tela para descobrir o código",
    "learning": "Reconhecer é mais fácil do que lembrar. Quando a tela mostra as opções, a pessoa escolhe com menos esforço e com menos erro do que quando precisa trazer a informação de fora. Ver references/heuristicas/h06-reconhecimento-sem-memorizacao.md.",
    "changeTypes": ["HTML-structure", "JavaScript"]
  }
]
```

## Para estudar

- Nielsen, J. (1994). *Enhancing the explanatory power of usability heuristics*. Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI '94), p. 152-158. https://doi.org/10.1145/191666.191729
- Nielsen Norman Group. *Memory Recognition and Recall in User Interfaces*. https://www.nngroup.com/articles/recognition-and-recall/
