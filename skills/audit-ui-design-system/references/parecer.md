# Parecer heurístico e localizações

O parecer é o arquivo `parecer.json` que o Claude escreve depois da coleta, com um item por problema de usabilidade encontrado. A finalização (`scripts/finalize.mjs --review parecer.json`) valida cada item e recusa o arquivo inteiro quando algum campo obrigatório falta, citando o índice do item e o campo. O arquivo [parecer.example.json](../assets/parecer.example.json) traz 3 itens completos, das heurísticas 1, 4 e 9.

## Cadeia de orientação

Todo item percorre a mesma sequência de raciocínio, da observação à forma de validar. Os campos de texto `title`, `observed`, `interpretation`, `heuristicRationale`, `proposal`, `validation` e `learning` são obrigatórios e exigem pelo menos 20 caracteres, `heuristic` é um inteiro de 1 a 10 e `alternatives` é uma lista com pelo menos um texto.

| Elo | Campo JSON | Conteúdo esperado |
| --- | --- | --- |
| Título | `title` | Frase que descreve o problema e a tela, legível fora de contexto. |
| Observado | `observed` | O que está na captura, no retrato do DOM ou no código, sem interpretação, com o seletor ou a região. |
| Interpretação | `interpretation` | Que dificuldade isso pode causar, em qual tarefa e para qual perfil. É uma previsão e precisa ser escrita como tal. |
| Heurística | `heuristic` e `heuristicRationale` | Número de 1 a 10 e a razão pela qual a heurística se aplica. |
| Outras explicações | `alternatives` | Lista com pelo menos uma explicação concorrente, como regra de negócio, perfil de permissão ou dado de homologação. |
| Proposta | `proposal` | Solução recomendada, preferindo componente ou *token* existente no design system. |
| Como validar | `validation` | Teste com usuários, métrica, revisão com Produto ou verificação no código. |
| Para aprender | `learning` | Parágrafo curto que explica o conceito envolvido, com referência ao roteiro da heurística em `references/heuristicas/`. |

## Campos de localização na coleta

Os campos abaixo ligam o item a uma captura existente. A validação confere em cascata `screen`, `state`, `profile` e `viewport` contra a cobertura da coleta e aponta o primeiro campo que não existe.

- `screen`: id da tela ou da jornada no `targets.json`.
- `state`: id do estado da tela, ou o valor de `capture` do passo, no caso de jornada. Linhas e passos com status `failed` ficam fora.
- `profile`: id do perfil. Telas sem `profiles` usam o perfil `anonimo`.
- `viewport`: no formato `1366x768`.
- `region`: `{"selector": "..."}` com o valor de `selector` copiado de um elemento do retrato do DOM da mesma captura (`snapshots/<id>.json`), ou `{"x", "y", "width", "height"}` em pixels da captura de página inteira, com largura e altura maiores que zero. Com `selector`, a finalização procura o seletor idêntico no retrato e copia a caixa do elemento para posicionar o marcador. Seletor ausente do retrato recusa o item com a mensagem "region seletor não encontrado no retrato da captura".

## Campos opcionais

- `changeTypes`: natureza provável da correção, com os valores `CSS`, `HTML-attributes`, `HTML-semantics`, `HTML-structure`, `JavaScript`, `Content` e `Design-system`.
- `expectedBehavior`: comportamento que se espera observar na pessoa depois de aplicada a proposta, escrito para continuar a palavra "então", com pelo menos 20 caracteres quando presente. O `teste-com-usuarios.md` monta a hipótese "Se `proposal`, então `expectedBehavior`, porque `interpretation`." e, sem o campo, registra `[LACUNA: comportamento esperado]`. O campo `validation` descreve o método de verificação e aparece em linha própria, como "Como validar".
- `sourceLocation`: `caminho/relativo:linha`, somente depois de ler o arquivo. A forma preferida de informar a localização é o arquivo `localizacoes.json`, descrito adiante.
- `messageKind` e `messageGuidelines`: tipo da mensagem e ids das diretrizes de [mensagens.md](mensagens.md) aplicadas pelo item. `messageGuidelines` é obrigatório quando `messageKind` está presente, e id inexistente recusa o item.
- `measured` e `relatedFindings`: `measured: true` exige que `relatedFindings` cite pelo menos um achado `confirmed` da coleta. O item passa a ter status `confirmed`. Sem medição, o status é `hypothesis`. O uso típico está no [roteiro da heurística 4](heuristicas/h04-consistencia-e-padroes.md).

Dois itens que geram a mesma impressão digital (mesma heurística, tela, estado, perfil, viewport e região) são recusados. Nesse caso, unir os itens ou diferenciar a região.

## Escala de severidade

A severidade do parecer vai no campo `usabilitySeverity`. Na avaliação heurística, ela é uma previsão do avaliador sobre o efeito na tarefa, e o relatório a apresenta como tal.

| Valor | Nível | Critério observável |
| --- | --- | --- |
| `critico` | Crítico | Impede a conclusão da tarefa ou leva a erro irreversível. |
| `alto` | Alto | Tarefa concluída, mas com desvio significativo, retrabalho ou necessidade de apoio. |
| `medio` | Médio | Conclusão com hesitação, tentativa e erro ou desconforto. |
| `baixo` | Baixo | Ruído percebido, sem impacto no percurso. |

A finalização também grava em `severity` o valor equivalente da escala das verificações automáticas (`critical`, `serious`, `moderate`, `minor`) para permitir o filtro único no relatório. Achados automáticos de consistência, design system e mensagem mantêm a própria severidade e nunca recebem `usabilitySeverity`, para que as duas réguas fiquem separadas.

## Exemplo ruim e o mesmo exemplo corrigido

O item abaixo é recusado pela validação e também deixaria a equipe sem orientação para corrigir o problema.

```json
[
  {
    "title": "Botão confuso",
    "heuristic": 1,
    "usabilitySeverity": "alto",
    "screen": "meta-edicao",
    "state": "inicial",
    "profile": "colaborador",
    "viewport": "1366x768",
    "region": {"selector": "button"},
    "observed": "O botão é ruim e os usuários vão errar.",
    "interpretation": "Usabilidade ruim.",
    "heuristicRationale": "Heurística 1.",
    "alternatives": [],
    "proposal": "Melhorar o botão.",
    "validation": "Testar.",
    "learning": "Botões devem ser claros."
  }
]
```

Problemas do item ruim:

- `title`, `interpretation`, `heuristicRationale`, `proposal`, `validation` e `learning` têm menos de 20 caracteres, e a validação recusa o item no primeiro deles, `title`.
- `alternatives` está vazio. Sem explicação concorrente, o leitor não sabe o que foi descartado.
- `observed` mistura observação e julgamento e afirma o comportamento de usuários sem dado.
- O seletor `button` não corresponde a nenhum seletor do retrato do DOM, que guarda um seletor único por elemento, e a finalização recusaria o item mesmo com os textos corrigidos.
- A proposta não indica componente nem *token*, e a validação não diz como medir.

O mesmo achado escrito conforme a cadeia de orientação:

```json
[
  {
    "title": "Botão de ícone sem rótulo no formulário de edição de meta",
    "heuristic": 6,
    "usabilitySeverity": "medio",
    "screen": "meta-edicao",
    "state": "inicial",
    "profile": "colaborador",
    "viewport": "1366x768",
    "region": {"selector": "#duplicar-meta"},
    "observed": "O botão #duplicar-meta mostra apenas um ícone de duas folhas sobrepostas, sem texto visível. O nome acessível no retrato do DOM é Duplicar meta, vindo de aria-label.",
    "interpretation": "A pessoa do perfil colaborador pode não reconhecer que o ícone duplica a meta e deixar de usar o recurso, recriando metas parecidas campo a campo.",
    "heuristicRationale": "A heurística 6 pede que as ações fiquem reconhecíveis na tela. O significado do ícone precisa ser lembrado, porque não há rótulo visível.",
    "alternatives": [
      "O ícone de duplicar pode ser usado em outras telas do sistema e já ser conhecido pelos colaboradores.",
      "A dica de ferramenta pode aparecer ao passar o mouse, o que a captura estática não registra."
    ],
    "proposal": "Usar a variante de botão com ícone e texto do design system, com o rótulo Duplicar meta visível.",
    "validation": "Em teste com usuários, pedir que a pessoa crie uma meta parecida com uma existente e registrar se ela usa o botão de duplicar.",
    "expectedBehavior": "a pessoa do perfil colaborador usa o botão Duplicar meta para criar a meta parecida, sem recriá-la campo a campo",
    "learning": "Ícones sem texto exigem que a pessoa lembre o significado. Rótulo visível ao lado do ícone permite reconhecer a ação na primeira leitura. Ver references/heuristicas/h06-reconhecimento-sem-memorizacao.md.",
    "changeTypes": ["Content", "HTML-structure"]
  }
]
```

## Localizações no código

O arquivo `localizacoes.json` associa achados da coleta a arquivo e linha, depois que o Claude confirmou o candidato lendo o código. O exemplo está em [localizacoes.example.json](../assets/localizacoes.example.json).

- `findingId`: id do achado no `audit.json` da coleta, no formato `F-xxxxxxxx`. Ids duplicados são recusados.
- `sourceLocation`: `caminho/relativo:linha`, com linha inteira positiva. O caminho pode ter espaço, como `Portal Web/Metas/Lista.aspx:12`, e é recusado quando é absoluto ou contém o segmento `..`.
- `note`: opcional, texto que explica a escolha da linha.

Os ids dos achados do parecer só existem depois da finalização. Para localizar um item do próprio parecer, informar `sourceLocation` no item.

## Filas de esforço

A finalização recalcula a natureza e a complexidade de cada achado (`classifyChange`) com as localizações aplicadas e atribui uma única fila, na ordem de precedência abaixo.

| Ordem | Fila | Valor em `lane` | Regra aplicada pelo código |
| --- | --- | --- | --- |
| 1 | Hipóteses para testar | `user-validation` | Status `hypothesis`. |
| 2 | Sem origem no código | `untraced` | Sem `sourceLocation`. |
| 3 | Correções rápidas | `simple` | Status `confirmed`, complexidade `low` e natureza restrita a `CSS`, `HTML-attributes` ou `Content`. |
| 4 | Decisões de design | `design-decision` | Todos os demais, incluindo achados `needs-review` com localização e alterações de *token* global ou componente compartilhado. |

A complexidade `low` só é atribuída com localização, sem alcance compartilhado, sem `JavaScript` nem `HTML-structure` na natureza e com menos de 10 arquivos consumidores conhecidos.
