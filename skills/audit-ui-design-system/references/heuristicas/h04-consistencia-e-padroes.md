# Heurística 4: consistência e padrões

Nome original: *Consistency and standards*. Roteiro de avaliação para quem escreve o parecer a partir das capturas, do retrato do DOM, da medição de consistência e do código.

## O que a heurística pede

A pessoa não deve precisar se perguntar se palavras, situações ou ações diferentes significam a mesma coisa. A consistência interna vale entre as telas do mesmo sistema e a externa vale em relação às convenções da plataforma e do design system.

Esta é a única heurística com medição automática na skill. A coleta compara elementos equivalentes entre telas e o parecer interpreta o que a medição encontrou.

## O que observar na tela

- Componentes com a mesma função e aparência diferente entre telas: botões primários, etiquetas de status, mensagens de alerta, cabeçalhos de tabela.
- O mesmo conceito com nomes diferentes, como Excluir em uma tela e Remover em outra para a mesma ação.
- Posição diferente de ações recorrentes, como Salvar à direita em um formulário e à esquerda em outro.
- Funcionalidade presente em uma tela e ausente em telas equivalentes, como ordenação em uma tabela de listagem e não em outra.

## O que conferir no código

- Se o elemento usa o componente do design system ou uma implementação paralela com estilo próprio.
- Se a cor ou o espaçamento divergente vem de valor literal no CSS ou de *token*.
- Se a classe que produz a variação é local da tela ou vem de folha de estilo compartilhada, o que muda a fila de esforço.

## Evidência a registrar

A medição automática produz dois tipos de achado, ambos com `heuristic: 4` e categoria `consistency`.

- `consistency-variant:<papel>`: elementos do mesmo papel e componente ou classe com estilos calculados diferentes entre telas. O achado traz `actual` (estilos da variante divergente), `expected` (estilos da variante de referência), `affectedScreens` e `evidence.tokenOrigin`. Fica `confirmed` quando a variante não casa com nenhum *token* e a referência casa com *token* lido do código (`origin: "code"`) ou com *token* de documentação marcado como `reviewed: true`. Nos demais casos fica `needs-review`.
- `consistency-presence:<id>`: elemento obrigatório ausente em um escopo, segundo uma regra `presenceRules` declarada no contrato do design system. O achado traz quantas ocorrências do escopo estão sem o elemento exigido e sai sempre `confirmed`.

Dois elementos pertencem ao mesmo grupo quando têm o mesmo papel e o mesmo componente instrumentado ou, sem componente, a mesma primeira classe não utilitária e as mesmas classes modificadoras BEM (com `--`, como `govuk-button--secondary`). A assinatura compara cor, fundo, borda, raio, fonte e altura, e a altura sai da comparação quando vale `auto` ou quando o elemento é `inline`. O papel `tag` vale só para classes com `tag`, `badge` ou `chip` como palavra inteira, delimitada por início, fim, `-` ou `_`, e nunca para `<label>` ou classe que contenha `label`.

Os grupos medidos ficam em `audit.json`, no campo `consistency.groups`, com todas as variantes, as telas que usam cada uma e o *token* correspondente. O relatório mostra esses grupos na seção de inconsistências medidas.

Quando o parecer se apoia em um desses achados, o item cita o `id` do achado em `relatedFindings` e declara `measured: true`. A finalização exige que pelo menos um dos achados citados esteja `confirmed` e então grava o item com status `confirmed`, porque a divergência foi medida. A leitura sobre o efeito na pessoa continua sendo uma previsão do avaliador e precisa ser escrita como tal no campo `interpretation`. Sem medição, o item fica como hipótese e entra na fila "Hipóteses para testar".

## Interpretações equivocadas comuns

- Tratar toda variante como erro. Uma variante pode ser intencional, como o botão de perigo em vermelho, e o grupo medido não distingue intenção.
- Confirmar divergência contra valor extraído só da documentação, sem revisão do time de design. Esse caso fica para revisão até o *token* ser marcado como `reviewed: true` no contrato.
- Comparar telas em viewports diferentes. A medição separa os grupos por viewport porque estilos responsivos mudam de propósito.
- Escrever um item de parecer para cada tela afetada. Um achado medido já lista `affectedScreens`, e o parecer deve tratar a causa uma vez.

## Exemplo de achado bem escrito

Achado apoiado na medição de consistência, em um sistema de gestão de metas fictício. O id `F-1a2b3c4d` representa um achado `consistency-variant:tag` confirmado na coleta.

```json
[
  {
    "title": "Etiqueta Em andamento com azul diferente das demais telas",
    "heuristic": 4,
    "usabilitySeverity": "baixo",
    "screen": "metas-lista",
    "state": "inicial",
    "profile": "gestor",
    "viewport": "1366x768",
    "region": {"selector": "#lista-metas > tbody > tr:nth-of-type(1) > td:nth-of-type(4) > span"},
    "observed": "A medição de consistência registrou a etiqueta .tag-status com fundo rgb(26, 115, 232) na lista de metas, enquanto as outras quatro telas usam rgb(0, 94, 184), valor do token color.status.andamento lido do código.",
    "interpretation": "A pessoa do perfil gestor pode interpretar a cor diferente como um status diferente e perder tempo comparando a etiqueta com as de outras telas, principalmente ao alternar entre a lista e o painel.",
    "heuristicRationale": "A heurística 4 pede que o mesmo elemento tenha a mesma aparência em todo o sistema. A etiqueta de status é o mesmo componente com duas cores medidas.",
    "alternatives": [
      "A lista de metas pode usar uma variante de etiqueta para metas com prazo próximo, ainda sem documentação no design system.",
      "A folha de estilo da tela pode ter sido escrita antes da criação do token e nunca migrada."
    ],
    "proposal": "Aplicar o token color.status.andamento à etiqueta da lista de metas, removendo o valor literal da folha de estilo da tela.",
    "validation": "Repetir a coleta e confirmar que o grupo de consistência da etiqueta passa a ter uma única variante. Conferir com o time de design se a variante era intencional.",
    "expectedBehavior": "a pessoa do perfil gestor associa a etiqueta ao mesmo status em todas as telas, sem comparar cores entre elas",
    "learning": "Consistência permite que a pessoa aprenda o significado de um elemento uma vez e o reconheça em todas as telas. A medição automática encontra a variação e o avaliador decide se ela é defeito ou variante legítima. Ver references/heuristicas/h04-consistencia-e-padroes.md.",
    "measured": true,
    "relatedFindings": ["F-1a2b3c4d"],
    "changeTypes": ["CSS"]
  }
]
```

## Para estudar

- Nielsen, J. (1994). *Enhancing the explanatory power of usability heuristics*. Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI '94), p. 152-158. https://doi.org/10.1145/191666.191729
- Nielsen Norman Group. *Maintain Consistency and Adhere to Standards (Usability Heuristic #4)*. https://www.nngroup.com/articles/consistency-and-standards/
