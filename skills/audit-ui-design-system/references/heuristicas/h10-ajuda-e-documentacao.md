# Heurística 10: ajuda e documentação

Nome original: *Help and documentation*. Roteiro de avaliação para quem escreve o parecer a partir das capturas, do retrato do DOM e do código.

## O que a heurística pede

O ideal é que o sistema possa ser usado sem documentação. Quando a ajuda é necessária, ela é fácil de encontrar, trata da tarefa que a pessoa está executando e apresenta passos concretos.

A avaliação procura campos e decisões que exigem conhecimento de regra de negócio e verifica se a tela oferece explicação no ponto de uso.

A ajuda contextual dentro das mensagens e as pistas de aprendizagem dos estados vazios são avaliadas também pelas diretrizes `E-E4` e `V-2` de [mensagens.md](../mensagens.md).

## O que observar na tela

- Campos com regra de cálculo ou de preenchimento que a tela não explica, como pesos que precisam somar 100%.
- Ícones de ajuda que abrem o manual geral na primeira página, sem levar à seção correspondente.
- Ajuda exibida apenas ao passar o mouse, inacessível por teclado e em telas de toque.
- Ausência de exemplos em campos de formato livre com expectativa implícita.

## O que conferir no código

- Se o texto de ajuda está no componente ou é carregado de um serviço externo indisponível em homologação.
- Se a dica de ferramenta do design system é acessível por teclado e anunciada por leitores de tela.
- Se o link de ajuda aponta para uma âncora específica ou para a página inicial da documentação.

## Evidência a registrar

- Captura com a região do campo ou da decisão sem explicação. Quando o elemento não tem seletor estável, registrar a região por coordenadas da captura.
- Destino do link de ajuda, quando existir, lido do retrato do DOM.
- Regra de negócio que a pessoa precisa conhecer, com a fonte (documentação, Produto ou outra tela).

## Interpretações equivocadas comuns

- Propor documentação para compensar um problema de outra heurística. Se o campo confunde porque usa termo técnico, a correção pertence à heurística 2.
- Considerar suficiente a existência de um manual. A heurística avalia se a ajuda é encontrada no momento da tarefa.
- Exigir ajuda contextual em todos os campos, o que aumenta o ruído da tela e conflita com a heurística 8.

## Exemplo de achado bem escrito

Achado sobre o formulário de edição de meta de um sistema de gestão de metas fictício, com região informada por coordenadas.

```json
[
  {
    "title": "Peso da meta sem explicação da regra de soma",
    "heuristic": 10,
    "usabilitySeverity": "baixo",
    "screen": "meta-edicao",
    "state": "inicial",
    "profile": "colaborador",
    "viewport": "1366x768",
    "region": {"x": 320, "y": 412, "width": 360, "height": 72},
    "observed": "O campo Peso da meta (%) aparece sem texto de apoio. O ícone de interrogação ao lado abre o manual geral do sistema em PDF, na primeira página, e não a seção sobre pesos.",
    "interpretation": "A pessoa do perfil colaborador pode não saber que os pesos de todas as suas metas precisam somar 100% e só descobrir a regra ao receber o erro no envio para aprovação.",
    "heuristicRationale": "A heurística 10 pede ajuda encontrável e voltada para a tarefa. A regra de soma é necessária para preencher o campo e a ajuda disponível é genérica.",
    "alternatives": [
      "A regra de soma pode ser apresentada em treinamento no início de cada ciclo de metas.",
      "O manual em PDF pode ter índice que leve à seção de pesos em poucos cliques."
    ],
    "proposal": "Incluir texto de apoio abaixo do campo com a frase A soma dos pesos de todas as suas metas deve ser 100% e exibir o total atual ao lado.",
    "validation": "Em teste com usuários, pedir o cadastro de duas metas com pesos definidos pela pessoa e registrar se a regra de soma é descoberta antes do envio.",
    "expectedBehavior": "a pessoa distribui os pesos com soma de 100% antes do primeiro envio do formulário",
    "learning": "A melhor ajuda aparece no ponto em que a dúvida surge e fala da tarefa em andamento. Um manual geral exige que a pessoa interrompa a tarefa para procurar a resposta. Ver references/heuristicas/h10-ajuda-e-documentacao.md.",
    "changeTypes": ["Content"]
  }
]
```

## Para estudar

- Nielsen, J. (1994). *Enhancing the explanatory power of usability heuristics*. Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI '94), p. 152-158. https://doi.org/10.1145/191666.191729
- Nielsen Norman Group. *Help and Documentation (Usability Heuristic #10)*. https://www.nngroup.com/articles/help-and-documentation/
