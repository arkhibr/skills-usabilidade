# Critérios de avaliação e complexidade

## Tipos de evidência

Todo achado tem um status, que o relatório exibe como tipo de evidência e usa como filtro.

- `confirmed`: contrato explícito violado, medição de consistência contra *token* confiável ou item do parecer com `measured: true`. A confirmação vale apenas para a regra, o estado, o perfil e a viewport avaliados.
- `needs-review`: padrão de mensagem detectado pelas verificações automáticas, identidade sem correspondência no catálogo, divergência entre telas sem *token* confiável, *wrapper* não resolvido ou expectativa de cenário não atendida sem `confirmed: true`.
- `hypothesis`: crítica de usabilidade, lacuna possível ou melhoria. Todo item do parecer sem medição entra assim e precisa dizer como validar.

A prioridade considera a criticidade da jornada e o alcance observado, além da contagem. Repetições da mesma causa ficam no mesmo grupo e não viram tarefas independentes sem necessidade.

## Severidade

Há duas escalas, mantidas em campos separados para que uma não seja lida com a régua da outra.

| Campo | Origem | Valores |
| --- | --- | --- |
| `severity` | Contratos, consistência medida e verificações de mensagem | `critical`, `serious`, `moderate`, `minor` |
| `usabilitySeverity` | Parecer heurístico | `critico`, `alto`, `medio`, `baixo` |

Os critérios de `usabilitySeverity` estão em [parecer.md](parecer.md). Nos itens do parecer, a finalização preenche também `severity` com o valor correspondente da escala automática para permitir o filtro único. Achados de consistência medidos saem com `severity: moderate` e sem `usabilitySeverity`, salvo quando uma regra de presença declara outra severidade.

## Avaliação heurística

- Ler os [roteiros das heurísticas](heuristicas/README.md) antes do parecer e seguir a cadeia de orientação de [parecer.md](parecer.md).
- Observação, interpretação, explicações concorrentes e forma de validação ficam em campos separados.
- Nenhum item afirma abandono, duração de tarefa ou satisfação sem dados. A avaliação heurística prevê dificuldades e não substitui o teste com usuários.
- A heurística 4 se apoia na medição automática de consistência. As heurísticas 1, 5, 9 e 10 se apoiam também no inventário e nas verificações de mensagens de [mensagens.md](mensagens.md). As demais dependem da leitura das capturas e do código pelo Claude.
- A rubrica de mensagens de erro produz notas de 1 a 4 e um conceito de A a D por mensagem. As notas são julgamento do avaliador e valem só para as mensagens capturadas.
- O Claude que executa a skill faz a avaliação sem chamar API de IA adicional.

## Design system

| Evidência | Classificação |
|---|---|
| Import oficial e prop literal fora do contrato | Desvio confirmado da política explícita |
| Seletor e estilo divergente | Desvio de apresentação confirmado, com origem e causa por rastrear |
| Variante de estilo entre telas contra *token* de código ou revisado | Inconsistência confirmada |
| Variante de estilo entre telas sem *token* confiável | Inconsistência para revisão, com decisão de design necessária |
| Falha em amostra oficial | Defeito da amostra confirmado, com investigação de código, configuração e conteúdo |
| Sem correspondência e catálogo parcial | Identidade não resolvida |
| Componente externo recorrente e comparação de finalidade | Candidato a lacuna ou consolidação, com decisão de design necessária |
| Mesmo valor visual, sem import ou *token* identificado | Similaridade, que não comprova adoção |
| Estado ausente dos documentos | Lacuna documental, que não comprova ausência no código |

A skill não verifica acessibilidade WCAG. Quando a avaliação de acessibilidade for necessária, ela é feita em separado, com ferramenta e critérios próprios.

## Natureza e complexidade

A natureza é um conjunto com os valores `CSS`, `HTML-attributes`, `HTML-semantics`, `HTML-structure`, `JavaScript`, `Content` e `Design-system`. A extensão do arquivo não define a natureza: JSX pode alterar só uma prop visual, CSS pode afetar o foco e HTML nativo pode dispensar JavaScript customizado.

A complexidade usa `level` (`low`, `medium`, `high`, `indeterminate`), `confidence`, `basis: "estimate"`, `scope`, `consumerFiles` e `reasons`, pela rubrica conservadora abaixo.

- Sem localização no código: indeterminada, com confiança baixa.
- Alteração local isolada e localizada, sem mudar contrato nem interação: candidata a baixa.
- Comportamento, estrutura ou componente compartilhado: candidata a média.
- *Token* global, migração de contrato ou 10 ou mais arquivos consumidores: candidata a alta.

Arquivos consumidores indicam alcance e não medem esforço, por isso a skill não fornece estimativa em horas. Depois de uma correção, o *diff* efetivo é comparado com a estimativa e os cenários afetados são executados de novo.

## Filas de esforço

Cada achado recebe uma única fila, calculada na finalização a partir do status, da localização e da complexidade. As regras e a ordem de precedência estão em [parecer.md](parecer.md).

| Fila | Leitura para a equipe |
| --- | --- |
| Hipóteses para testar | Hipóteses que vão para o roteiro `teste-com-usuarios.md` antes de qualquer correção. |
| Sem origem no código | Problemas confirmados ou para revisão que ainda precisam de arquivo e linha. |
| Correções rápidas | Correções locais de CSS, atributo HTML ou conteúdo, com localização conhecida. |
| Decisões de design | Mudanças que envolvem *token* global, componente compartilhado, estrutura, comportamento ou divergência sem regra oficial. |

## Apresentação

O relatório prioriza o efeito para a pessoa, a captura com o marcador, o esperado e o observado, a correção proposta, o alcance e a confiança. Tipos de evidência e filas aparecem com texto, além da cor. O relatório não usa nota agregada como medida de usabilidade. O conceito da rubrica de mensagens vale só para as mensagens pontuadas.
