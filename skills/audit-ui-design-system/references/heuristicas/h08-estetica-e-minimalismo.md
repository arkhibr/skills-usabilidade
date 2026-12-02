# Heurística 8: estética e design minimalista

Nome original: *Aesthetic and minimalist design*. Roteiro de avaliação para quem escreve o parecer a partir das capturas, do retrato do DOM e do código.

## O que a heurística pede

Cada informação a mais na tela compete com as informações relevantes e reduz a visibilidade delas. A tela mostra o que a tarefa exige e organiza o restante por prioridade.

A avaliação verifica se a hierarquia visual destaca o que a pessoa precisa para a tarefa principal da tela e se há conteúdo repetido ou sem uso.

## O que observar na tela

- Blocos com o mesmo peso visual para informações de importância diferente.
- Informação repetida na mesma tela, como o mesmo indicador em dois cartões com unidades diferentes.
- Textos de instrução longos permanentes em telas usadas todos os dias.
- Ação principal sem destaque em relação às ações secundárias.

## O que conferir no código

- Se os cartões ou blocos repetidos vêm do mesmo componente com configurações diferentes.
- Se a configuração da tela permite ocultar blocos por perfil.
- Se os estilos de destaque usam os *tokens* de hierarquia do design system, como tamanhos de título e variantes de botão.

## Evidência a registrar

- Captura da tela inteira com a região dos blocos concorrentes.
- Contagem de blocos, cartões ou campos, lida do retrato do DOM.
- Tarefa principal da tela para o perfil avaliado, com a fonte dessa definição.

## Interpretações equivocadas comuns

- Avaliar gosto visual. A heurística trata de relevância da informação e de hierarquia, e cores ou fontes fora do padrão pertencem à heurística 4 e ao design system.
- Propor remover informação sem saber se outro perfil depende dela. Confirmar com Produto ou avaliar a tela nos outros perfis.
- Confundir densidade com excesso. Telas operacionais densas podem ser adequadas para quem trabalha com elas o dia inteiro.

## Exemplo de achado bem escrito

Achado sobre o painel de indicadores de um sistema de gestão de metas fictício.

```json
[
  {
    "title": "Painel com cartões repetidos e sem destaque para o indicador principal",
    "heuristic": 8,
    "usabilitySeverity": "baixo",
    "screen": "painel-indicadores",
    "state": "inicial",
    "profile": "gestor",
    "viewport": "1366x768",
    "region": {"x": 24, "y": 160, "width": 1318, "height": 640},
    "observed": "O contêiner #painel-cartoes tem 14 cartões com o mesmo tamanho e estilo. Três cartões mostram o atingimento da equipe em percentual, em pontos e em quantidade de metas concluídas, lado a lado.",
    "interpretation": "A pessoa do perfil gestor pode demorar para localizar o atingimento geral da equipe, que é a informação usada na reunião de acompanhamento, e pode ler valores diferentes como indicadores diferentes.",
    "heuristicRationale": "A heurística 8 pede que a informação relevante não dispute atenção com informação redundante. Os três cartões tratam do mesmo indicador e todos os cartões têm o mesmo peso.",
    "alternatives": [
      "Cada unidade de medida pode atender a uma área diferente da empresa que usa o mesmo painel.",
      "O painel pode ser configurável por pessoa e a configuração padrão de homologação pode não representar o uso real."
    ],
    "proposal": "Unificar os três cartões em um cartão principal de atingimento com as unidades como detalhe e dar a ele o destaque de título previsto no design system.",
    "validation": "Em teste com usuários do perfil gestor, pedir o atingimento atual da equipe e registrar o tempo e o cartão consultado. Conferir com Produto quais unidades são usadas em reunião.",
    "expectedBehavior": "a pessoa do perfil gestor localiza o atingimento da equipe no primeiro cartão consultado",
    "learning": "Minimalismo trata de prioridade da informação. Quando tudo tem o mesmo peso visual, a pessoa precisa ler tudo para encontrar o que procura. Ver references/heuristicas/h08-estetica-e-minimalismo.md.",
    "changeTypes": ["HTML-structure", "Content"]
  }
]
```

## Para estudar

- Nielsen, J. (1994). *Enhancing the explanatory power of usability heuristics*. Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI '94), p. 152-158. https://doi.org/10.1145/191666.191729
- Nielsen Norman Group. *Aesthetic and Minimalist Design (Usability Heuristic #8)*. https://www.nngroup.com/articles/aesthetic-minimalist-design/
