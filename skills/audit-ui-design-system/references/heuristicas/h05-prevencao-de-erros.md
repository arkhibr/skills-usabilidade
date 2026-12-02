# Heurística 5: prevenção de erros

Nome original: *Error prevention*. Roteiro de avaliação para quem escreve o parecer a partir das capturas, do retrato do DOM e do código.

## O que a heurística pede

Um desenho que impede o erro antes que ele aconteça vale mais do que uma boa mensagem de erro. A heurística cobre dois tipos de erro descritos pelo Nielsen Norman Group: o deslize, quando a pessoa sabe o que quer e executa a ação errada por distração, e o engano, quando a pessoa forma uma ideia errada sobre como o sistema funciona.

A avaliação procura condições que favorecem o erro e verifica se a tela pede confirmação antes de ações destrutivas ou irreversíveis.

Os diálogos de confirmação e a informação das restrições antes do preenchimento são avaliados também pelas diretrizes `C-1` a `C-5`, `F-3` e `E-E1` de [mensagens.md](../mensagens.md).

## O que observar na tela

- Ações destrutivas próximas de ações frequentes, com o mesmo estilo visual, como Excluir ao lado de Editar.
- Campos de formato restrito (data, CPF, percentual) aceitos como texto livre, sem máscara nem exemplo.
- Valores padrão que levam a uma escolha arriscada, como um período de vigência já preenchido com o ano anterior.
- Ausência de confirmação antes de exclusão, envio para aprovação ou outra ação sem volta.

## O que conferir no código

- Se o tratador da ação destrutiva chama a rotina de exclusão diretamente ou abre uma confirmação antes.
- Se o campo usa `type`, `min`, `max`, `pattern` ou máscara, ou se a validação existe só no servidor.
- Se a exclusão é física ou lógica, porque isso define o custo real do erro.

## Evidência a registrar

- Captura com a posição dos controles próximos e o seletor de cada um.
- Distância entre os alvos, quando relevante, medida pela caixa delimitadora do retrato do DOM.
- Trecho do código do tratador da ação, confirmando a ausência de confirmação, quando a localização já foi feita.

## Interpretações equivocadas comuns

- Pedir confirmação para toda ação. Confirmação em excesso faz a pessoa clicar em confirmar sem ler, e o recurso perde o efeito.
- Concluir que não há confirmação a partir de uma captura estática. Sem jornada que clique na ação ou sem leitura do código, o achado fica com a interpretação explícita de que a confirmação não foi verificada.
- Tratar como prevenção de erros a qualidade da mensagem exibida depois do erro, que pertence à heurística 9.

## Exemplo de achado bem escrito

Achado sobre a lista de metas de um sistema de gestão de metas fictício.

```json
[
  {
    "title": "Excluir meta sem confirmação e ao lado de Editar",
    "heuristic": 5,
    "usabilitySeverity": "alto",
    "screen": "metas-lista",
    "state": "inicial",
    "profile": "gestor",
    "viewport": "1366x768",
    "region": {"selector": "#lista-metas > tbody > tr:nth-of-type(1) > td:nth-of-type(5) > button:nth-of-type(2)"},
    "observed": "Cada linha da lista tem os botões de ícone Editar e Excluir com o mesmo estilo e 4 px de distância entre as caixas. No código, o tratador do botão Excluir chama excluirMeta(id) sem abrir confirmação.",
    "interpretation": "A pessoa do perfil gestor que pretende editar uma meta pode clicar em Excluir por engano e remover a meta sem aviso, com perda do histórico de acompanhamento daquela meta.",
    "heuristicRationale": "A heurística 5 pede que o desenho evite deslizes em ações destrutivas. Os dois alvos são próximos, parecidos e a exclusão é imediata.",
    "alternatives": [
      "A exclusão pode ser lógica e reversível por um administrador, o que reduz o custo do erro.",
      "O perfil gestor pode raramente excluir metas, o que torna o deslize menos provável."
    ],
    "proposal": "Usar o estilo de ação de perigo do design system para Excluir, afastar o botão de Editar e abrir o diálogo de confirmação padrão antes da exclusão.",
    "validation": "Confirmar com a equipe de desenvolvimento se a exclusão é lógica ou física e medir, nos registros de auditoria do sistema, quantas metas excluídas são recriadas em seguida.",
    "expectedBehavior": "a pessoa do perfil gestor deixa de excluir metas por engano e o número de metas recriadas após exclusão diminui",
    "learning": "Prevenção de erros trata da causa e a mensagem de erro trata do efeito. Deslizes acontecem com pessoas experientes e são evitados por distância, diferença visual e confirmação proporcional ao custo do erro. Ver references/heuristicas/h05-prevencao-de-erros.md.",
    "changeTypes": ["CSS", "JavaScript"]
  }
]
```

## Para estudar

- Nielsen, J. (1994). *Enhancing the explanatory power of usability heuristics*. Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI '94), p. 152-158. https://doi.org/10.1145/191666.191729
- Nielsen Norman Group. *Preventing User Errors: Avoiding Unconscious Slips*. https://www.nngroup.com/articles/slips/
- Nielsen Norman Group. *Preventing User Errors: Avoiding Conscious Mistakes*. https://www.nngroup.com/articles/user-mistakes/
