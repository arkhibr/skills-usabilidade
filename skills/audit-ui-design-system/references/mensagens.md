# Análise de mensagens

A análise de mensagens avalia o texto, a posição e a forma de exibição das mensagens que a interface mostra à pessoa: erro, aviso, sucesso, informação, confirmação, estado vazio e carregamento. Ela usa as diretrizes publicadas pelo Nielsen Norman Group e alimenta principalmente as heurísticas 1, 5, 9 e 10.

A análise tem três mecanismos, que se somam ao parecer heurístico:

1. O inventário de mensagens, gravado pela coleta em cada captura.
2. As verificações automáticas, que registram padrões textuais e estruturais como achados para revisão.
3. A rubrica de mensagens de erro, em que o Claude pontua cada mensagem de erro nas 12 diretrizes do Nielsen Norman Group.

## Provocar as mensagens na coleta

A coleta só encontra as mensagens que estão na tela no momento da captura. Mensagem de erro, sucesso ou estado vazio que nenhum estado do `targets.json` provoca fica fora da análise, e o relatório registra essa limitação.

Ao escrever o `targets.json`, declarar estados que provocam as mensagens de cada tela avaliada, sempre com seletores do retrato do DOM e sem ação de negócio inventada.

| Mensagem | Estado típico a declarar |
| --- | --- |
| Erro de validação | Enviar o formulário com um campo obrigatório vazio, e preencher um campo com formato errado e sair dele. |
| Erro do sistema | Ação que a homologação recusa de forma previsível, como um registro duplicado, somente com `allowWrites: true`. |
| Sucesso | Salvar um registro em homologação, com `allowWrites: true` e `writes: true` no passo. |
| Confirmação | Clicar em excluir ou descartar e capturar o diálogo antes de responder. O passo seguinte cancela o diálogo. |
| Estado vazio | Aplicar um filtro sem resultado ou abrir uma lista sem registros para o perfil. |
| Carregamento | Capturar logo depois da ação, com `waitFor` no indicador de progresso. |

Gravações seguem as regras da coleta em [fluxo.md](fluxo.md). Sem autorização de gravação, os estados de sucesso e de erro do sistema ficam de fora e entram como lacuna no resumo.

## Inventário de mensagens

Em cada captura, a coleta grava em `messageList` as mensagens visíveis e os campos marcados com erro. O resumo por tipo fica em `messages` na linha de cobertura.

Um elemento entra no inventário quando atende a um destes critérios:

- Papel ARIA de mensagem ou de diálogo: `alert`, `alertdialog`, `status`, `log`, `dialog`, `progressbar`, `aria-live` diferente de `off`, `aria-busy="true"`, `output` ou `dialog` aberto.
- Referência por `aria-describedby` ou `aria-errormessage` de um campo marcado com erro.
- Classe ou id com palavra típica de mensagem, como `error`, `erro`, `alert`, `warning`, `aviso`, `success`, `sucesso`, `toast`, `snackbar`, `notification`, `feedback`, `message`, `empty`, `vazio`, `no-results`, `validation`, `helper-text`, `spinner` ou `loading`.

Quando um candidato está dentro de outro, fica o mais externo. Cada item registra:

| Campo | Conteúdo |
| --- | --- |
| `kind` | `error`, `warning`, `success`, `info`, `confirmation`, `empty` ou `loading`, inferido pelo papel, pela classe e pelo texto. |
| `presentation` | `inline` (associada a um campo), `toast` (posição fixa ou classe de notificação), `banner` (60% ou mais da largura da janela), `dialog` ou `page`. |
| `text`, `actions` | Texto visível e rótulos dos botões e links da mensagem. Mensagem dentro de `maskSelectors` fica com `masked: true` e sem texto. |
| `field` | Campo associado, com nome, se está marcado com erro, se a associação é por ARIA ou por proximidade no DOM, e a distância em pixels. |
| `selector`, `box` | Seletor único e caixa em coordenadas de página, para o marcador no relatório. |

Os campos com `aria-invalid="true"` ou com a pseudo-classe `:user-invalid` entram em `invalidFields`, com `hasMessage` indicando se algum item do inventário está associado a eles.

A classificação de `kind` e `presentation` é inferência por regra. O parecer confere a captura antes de usar a classificação como evidência.

## Verificações automáticas

As verificações abaixo produzem achados da categoria `message`, sempre com status `needs-review`. Elas detectam um padrão observável no texto ou na estrutura, e o parecer decide se o padrão prejudica a pessoa naquele contexto.

| Regra | O que detecta | Diretrizes |
| --- | --- | --- |
| `message-technical-code` | Erro ou aviso com código HTTP, nome de exceção, `null`, `undefined`, código de banco de dados, rastro de pilha ou identificador técnico. | `E-C1` |
| `message-generic` | Erro ou aviso que se resume a uma frase genérica, como "Ocorreu um erro" ou "Algo deu errado". | `E-C2`, `E-C3` |
| `message-blame-or-negative` | Erro ou aviso com termo que rotula a entrada ou a pessoa, como inválido, ilegal, proibido ou incorreto. | `E-C4` |
| `message-shouting` | Mensagem com três ou mais palavras seguidas em caixa alta, ou com exclamações repetidas. | `E-C4` |
| `message-error-in-toast` | Erro exibido em notificação flutuante. | `N-2`, `E-V3` |
| `message-field-without-text` | Campo marcado com erro sem mensagem textual associada ou próxima. | `E-V2`, `E-V1` |
| `message-confirmation-generic-actions` | Diálogo de confirmação em que todos os botões são genéricos, como Sim, Não, OK ou Cancelar. | `C-3` |
| `message-confirmation-vague` | Diálogo de confirmação cujo texto se resume a "Tem certeza?" ou equivalente. | `C-2` |
| `message-empty-while-loading` | Estado vazio exibido junto com indicador de carregamento na mesma captura. | `V-1`, `V-4` |
| `message-empty-without-path` | Estado vazio sem botão nem link para a próxima ação. | `V-3` |

As verificações não cobrem o tempo de exibição de notificações, a ordem de foco, a leitura por leitor de tela nem o comportamento antes do envio. Esses pontos ficam para o parecer e para o teste com usuários.

## Diretrizes de mensagem

Cada diretriz tem um id usado pelas verificações, pelo parecer e pela rubrica. O texto é paráfrase das fontes listadas ao final, e a coluna Heurística indica a heurística de Nielsen mais próxima.

### Mensagem de erro

As 12 diretrizes de *Error-Message Guidelines*, na ordem do artigo e da rubrica.

| Id | Diretriz | Heurística |
| --- | --- | --- |
| `E-V1` | A mensagem de erro aparece perto da origem do erro, sem exigir interação extra para ser vista. | 9 |
| `E-V2` | O erro usa indicadores perceptíveis e redundantes, como texto, ícone, borda e fundo, e nunca depende só da cor ou de animação. | 9 |
| `E-V3` | A forma de exibir o erro é proporcional ao impacto. Diálogo modal fica para decisão de consequência, e faixa, notificação ou rótulo ficam para o que é passivo. Aviso não tem a aparência de erro. | 9 |
| `E-V4` | O erro só aparece depois que a pessoa forneceu a entrada de propósito, e nunca enquanto ela ainda explora ou preenche o campo. | 9 |
| `E-C1` | A mensagem usa linguagem legível por pessoas, sem jargão de implementação, e o código de erro fica minimizado ou só aparece a pedido. | 9 |
| `E-C2` | A mensagem descreve o problema de forma concisa e precisa, com o essencial no início. | 9 |
| `E-C3` | A mensagem oferece orientação construtiva, suficiente para resolver o problema com pouco esforço. | 9 |
| `E-C4` | A mensagem tem tom positivo, atribui a responsabilidade ao sistema e não culpa a pessoa. | 9 |
| `E-E1` | A interface previne os erros mais prováveis, avisando antes que a pessoa os cometa. | 5 |
| `E-E2` | Depois do erro, a entrada original é preservada, mesmo incorreta. | 9 |
| `E-E3` | A interface reduz o esforço de correção, oferecendo uma correção provável ou a opção de dispensar um aviso. | 9 |
| `E-E4` | A mensagem ensina de forma breve como o sistema funciona, com ao menos um recurso de ajuda contextual. | 10 |

### Erro em formulário

| Id | Diretriz | Heurística |
| --- | --- | --- |
| `F-1` | O resumo de erros no topo do formulário não é a única indicação, e cada campo com erro tem a mensagem ao lado. | 9 |
| `F-2` | O erro não é comunicado por dica flutuante que só aparece ao passar o mouse sobre um ícone. | 9 |
| `F-3` | Restrições do campo, como formato e tamanho, são informadas antes do preenchimento. | 5 |

### Validação, notificação e sucesso

| Id | Diretriz | Heurística |
| --- | --- | --- |
| `N-1` | A validação trata da entrada da pessoa, aparece junto ao campo validado e diz como corrigir. | 9 |
| `N-2` | O nível de interrupção corresponde à importância. Notificação passiva não bloqueia, informação essencial não depende de notificação passiva, e erro não é exibido em notificação temporária. | 1 |
| `N-3` | Visual de erro, como texto vermelho e símbolo de alerta, fica reservado a mensagens críticas que interrompem o trabalho. | 8 |
| `N-4` | O resultado de cada ação é informado de imediato, dizendo se ela foi concluída. | 1 |
| `N-5` | A notificação tem contexto suficiente para ser entendida sozinha. | 1 |
| `N-6` | Diálogo modal fica reservado a avisos que evitam erro crítico ou a informação essencial para continuar. | 3 |

### Diálogo de confirmação

| Id | Diretriz | Heurística |
| --- | --- | --- |
| `C-1` | A confirmação é usada antes de ações de consequência séria, como destruir trabalho, gerar custo ou algo irreversível, e não em ações rotineiras. | 5 |
| `C-2` | O diálogo descreve, em termos da pessoa, o que a ação vai fazer. | 5 |
| `C-3` | Os botões resumem o resultado, como "Excluir meta" e "Manter meta". | 5 |
| `C-4` | Quando a ação pode ser desfeita, desfazer é oferecido, e a confirmação fica para o que não tem volta. | 3 |
| `C-5` | O diálogo não traz a opção de confirmar como padrão. | 5 |

### Estado vazio e carregamento

| Id | Diretriz | Heurística |
| --- | --- | --- |
| `V-1` | O estado vazio informa por que não há conteúdo e não aparece enquanto o conteúdo ainda carrega. | 1 |
| `V-2` | O estado vazio diz o que apareceria ali e como preencher a área. | 10 |
| `V-3` | O estado vazio oferece botão ou link para a tarefa que preenche a área. | 7 |
| `V-4` | Enquanto um processo está em andamento, a tela mostra indicador de progresso. | 1 |

## Mensagens no parecer

Item do parecer que trata de uma mensagem informa dois campos opcionais, além da cadeia de orientação de [parecer.md](parecer.md):

- `messageKind`: tipo da mensagem, com os mesmos valores de `kind` do inventário.
- `messageGuidelines`: lista com os ids das diretrizes que o item aplica, como `["E-C3", "E-E2"]`. É obrigatório quando `messageKind` está presente.

A finalização recusa id de diretriz inexistente. O campo `heuristic` continua obrigatório e segue a coluna Heurística das tabelas acima, salvo quando outra heurística explicar melhor a dificuldade.

Para cada mensagem do inventário, o parecer confere o que as verificações automáticas não alcançam: se a orientação resolve o problema (`E-C3`), se a entrada foi preservada (`E-E2`), se o erro aparece antes da hora (`E-V4`), se o resultado de cada ação salva é informado (`N-4`) e se a confirmação se justifica pela consequência da ação (`C-1`). Um achado automático com status `needs-review` que o parecer confirma pela captura entra no parecer com `measured: true` e `relatedFindings` citando o achado.

Exemplo de item:

```json
{
  "title": "Erro de peso da meta sem dizer o valor aceito no cadastro de meta",
  "heuristic": 9,
  "usabilitySeverity": "alto",
  "screen": "meta-edicao",
  "state": "erro-validacao",
  "profile": "colaborador",
  "viewport": "1366x768",
  "region": {"selector": "#peso-erro"},
  "messageKind": "error",
  "messageGuidelines": ["E-C3", "E-V1"],
  "observed": "Depois do envio com Peso da meta igual a 150, o texto Valor inválido aparece abaixo do campo #peso-meta. O texto não informa o intervalo aceito.",
  "interpretation": "A pessoa do perfil colaborador pode tentar valores ao acaso até acertar, porque a mensagem diz que há erro e não diz o que o sistema espera.",
  "heuristicRationale": "A heurística 9 pede que a mensagem sugira uma solução. A diretriz E-C3 pede orientação suficiente para resolver o problema com pouco esforço.",
  "alternatives": ["O intervalo aceito pode estar escrito na ajuda do campo, fora da área capturada."],
  "proposal": "Trocar o texto por Informe um peso entre 0 e 100 e manter o valor digitado no campo para a correção.",
  "validation": "Em teste com usuários, pedir que a pessoa cadastre uma meta com peso acima de 100 e registrar quantas tentativas ela faz até salvar.",
  "learning": "A mensagem de erro útil diz o que aconteceu e o que fazer, com o valor esperado. Ver references/mensagens.md, diretriz E-C3.",
  "changeTypes": ["Content"]
}
```

## Rubrica de mensagens de erro

A rubrica aplica o *An Error Messages Scoring Rubric* do Nielsen Norman Group às mensagens de erro e de aviso do inventário. O Claude grava a pontuação em `rubrica-mensagens.json`, e a finalização a recebe por `--messages`.

```json
[
  {
    "screen": "meta-edicao",
    "state": "erro-validacao",
    "profile": "colaborador",
    "viewport": "1366x768",
    "messageId": "m1",
    "scores": {"E-V1": 4, "E-V2": 3, "E-V3": 4, "E-V4": null, "E-C1": 4, "E-C2": 3, "E-C3": 1.5, "E-C4": 2, "E-E1": null, "E-E2": 4, "E-E3": 1, "E-E4": 1},
    "comments": {"E-C3": "Não informa o intervalo aceito.", "E-C4": "Usa o termo inválido.", "E-E3": "Não sugere valor.", "E-E4": "Sem ajuda contextual."}
  }
]
```

Regras de preenchimento, verificadas pela finalização:

- `messageId` existe no `messageList` da captura indicada por tela, estado, perfil e viewport.
- `scores` traz as 12 diretrizes. Cada nota vai de 1 a 4, com passo de meio ponto, ou `null` quando a diretriz não se aplica à mensagem, como `E-V4` para um erro do servidor.
- Nota igual ou menor que 2 exige comentário em `comments` com o que foi observado.
- Uma mensagem é pontuada uma única vez por captura.

Escala de cada diretriz: 4 é excelente, 3 é bom, 2 é regular e 1 é ruim. A fonte define só o critério de excelente, reproduzido abaixo, e cada critério ausente reduz a nota.

| Id | Critério de nota 4 |
| --- | --- |
| `E-V1` | A mensagem fica ao lado do elemento afetado e é vista sem interação extra. Em diálogo modal, fica desobstruída e dentro da página que pede atenção. |
| `E-V2` | Pelo menos três indicadores, como rótulo, ícone, borda e fundo, reservados a erros e avisos. Animação não essencial dura de 100 a 500 ms. |
| `E-V3` | Diálogo modal só para decisões de consequência que pedem ação. Aviso passivo usa faixa, notificação, balão ou rótulo, e aviso não tem aparência de erro. |
| `E-V4` | O erro aparece depois que a pessoa forneceu a entrada de propósito, e entradas propensas a erro recebem orientação em tempo real. |
| `E-C1` | Texto de leitura fácil, código de erro minimizado ou mostrado a pedido, e nenhum jargão de implementação. |
| `E-C2` | Equilíbrio entre brevidade e detalhe que a pessoa reconhece, essencial no início e sem erro de grafia ou de gramática. |
| `E-C3` | A solução descrita basta para resolver o problema com pouco esforço. |
| `E-C4` | Tom positivo, responsabilidade atribuída ao sistema e nenhum humor. |
| `E-E1` | O sistema e a mensagem mantêm alinhados o objetivo da pessoa, o do produto e a entrada fornecida. |
| `E-E2` | A entrada original, mesmo incorreta, é preservada e citada na mensagem. |
| `E-E3` | A mensagem oferece correção com alta chance de resolver o erro, ou permite dispensar o aviso, com pouco esforço. |
| `E-E4` | Há ao menos um recurso de ajuda contextual, de acesso imediato. |

A finalização calcula a média de cada mensagem sobre as diretrizes aplicáveis, a média por diretriz e a média geral, e converte a média, arredondada a uma casa decimal, no conceito da fonte:

| Conceito | Média | Leitura |
| --- | --- | --- |
| A | 3,3 a 4,0 | Experiência de alto nível em todas as dimensões. |
| B | 2,5 a 3,2 | Ao menos uma dimensão está atrás das demais. |
| C | 1,6 a 2,4 | Priorização fraca, em geral por notas baixas de eficiência. |
| D | até 1,5 | Deficiências significativas, possivelmente de origem sistêmica. |

As notas são julgamento do avaliador sobre as mensagens capturadas. A média por diretriz aponta onde está a dívida das mensagens, e o conceito não substitui o teste com usuários nem vale para mensagens que a coleta não provocou.

## Fontes

- Neusesser, T. e Sunwall, E. (2023). *Error-Message Guidelines*. Nielsen Norman Group. https://www.nngroup.com/articles/error-message-guidelines/
- Neusesser, T. e Sunwall, E. (2023). *An Error Messages Scoring Rubric*. Nielsen Norman Group. https://www.nngroup.com/articles/error-messages-scoring-rubric/
- Kaplan, K. (2022). *Hostile Patterns in Error Messages*. Nielsen Norman Group. https://www.nngroup.com/articles/hostile-error-messages/
- Krause, R. (2019). *10 Design Guidelines for Reporting Errors in Forms*. Nielsen Norman Group. https://www.nngroup.com/articles/errors-forms-design-guidelines/
- Flaherty, K. (2024). *Indicators, Validations, and Notifications: Pick the Correct Communication Option*. Nielsen Norman Group. https://www.nngroup.com/articles/indicators-validations-notifications/
- Nielsen, J. (2018). *Confirmation Dialogs Can Prevent User Errors (If Not Overused)*. Nielsen Norman Group. https://www.nngroup.com/articles/confirmation-dialog/
- Fessenden, T. (2017). *Modal & Nonmodal Dialogs: When (& When Not) to Use Them*. Nielsen Norman Group. https://www.nngroup.com/articles/modal-nonmodal-dialog/
- Kaplan, K. (2021). *Designing Empty States in Complex Applications: 3 Guidelines*. Nielsen Norman Group. https://www.nngroup.com/articles/empty-state-interface-design/
- Harley, A. (2018). *Visibility of System Status*. Nielsen Norman Group. https://www.nngroup.com/articles/visibility-system-status/
