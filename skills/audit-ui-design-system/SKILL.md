---
name: audit-ui-design-system
description: Executar avaliação heurística de usabilidade de aplicações web, com perfis de usuário autenticados e jornadas completas. Usar para aplicar as 10 heurísticas de Nielsen com roteiros por heurística, analisar as mensagens exibidas ao usuário (erro, validação, sucesso, confirmação, estado vazio e carregamento) pelas diretrizes do Nielsen Norman Group e pela rubrica de mensagens de erro, medir a consistência entre telas contra os tokens do design system, localizar a origem dos achados no código e gerar um relatório HTML autocontido com filas de esforço e um roteiro para teste com usuários. Não verifica acessibilidade WCAG. Usa somente bibliotecas livres, sem serviços comerciais nem API de IA adicional.
---

# Avaliar interfaces com heurísticas de usabilidade e análise de mensagens

## Executar no Claude

Ler [claude.md](references/claude.md) antes da primeira execução, que no Claude Code começa pelo comando `/audit-ui-design-system` e no Claude começa pelo pedido da skill pelo nome.

Resolver scripts e referências pela pasta deste `SKILL.md`, que no Claude Code é `${CLAUDE_SKILL_DIR}`, e nunca pelo diretório de trabalho do projeto. Se a pasta não for gravável, copiar o pacote sem `node_modules` para uma pasta de trabalho antes de instalar as dependências.

Verificar Node.js 24 ou superior, Chromium, acesso às URLs, variáveis de credencial e acesso de leitura ao Azure DevOps antes de avaliar. O que faltar é registrado como bloqueio no resumo, sem simulação de resultado e sem chamada a API de IA.

## Modo conversa

No Claude Code, quando a pessoa invocar `/audit-ui-design-system` sem os parâmetros completos, ou pedir a avaliação de um site ou aplicação, siga [conversa.md](references/conversa.md): instalar o que faltar com `app/instalar.mjs` (no Mac, `instalar-mac.command`; no Windows, `instalar-windows.cmd`; os dois também instalam o Node.js e copiam a skill para o lugar certo), entrevistar pela conversa, validar e gravar o pedido, rodar `app/run.mjs` em segundo plano, confirmar o login de cada perfil pela conversa e devolver o resumo. A entrevista, o login e o resultado passam pela interface do Claude; o parecer é escrito pelo `app/run.mjs`, não pela sessão. O fluxo manual abaixo vale para os casos que o roteiro não cobre.

## App local

`npm start` abre uma tela de parametrização que executa a esteira completa, inclusive as duas etapas que usam o Claude, e grava os HTMLs numa pasta de saída. Detalhes, requisitos e limites em [app.md](references/app.md). Os passos do fluxo abaixo valem para a execução manual, sem o app.

## Parâmetros

Obrigatórios, em linguagem natural ou JSON:

1. `nativeDesignSystem`: fontes originais do design system, como repositório, pacote, Storybook, documentação, *tokens* DTCG ou JSON e exportação do Figma. Sem design system, usar [design-system.sem-design-system.json](assets/design-system.sem-design-system.json) e declarar a limitação. A consistência entre telas continua medida, sem *token* de referência.
2. `targets`: telas, estados, perfis de usuário de teste e jornadas a avaliar.

Opcionais: repositórios de código no Azure DevOps ou pastas locais, viewports, *locale*, máscaras para dados privados, avaliação anterior para comparação e a pasta de perfil do cliente.

- Formatos e contratos: [inputs.md](references/inputs.md).
- Critérios de evidência, severidade e complexidade: [evaluation.md](references/evaluation.md).
- Inventário, verificações, diretrizes e rubrica de mensagens: [mensagens.md](references/mensagens.md).
- Licenças e fontes das bibliotecas: [libraries.md](references/libraries.md).

## Fluxo

O detalhe de cada passo, com comandos completos, está em [fluxo.md](references/fluxo.md). A avaliação tem duas fases: a coleta determinística (`scripts/audit.mjs`) e a finalização (`scripts/finalize.mjs`), que incorpora o parecer e as localizações escritos pelo Claude.

1. **Verificar o ambiente.** Instalar as dependências com `npm ci --omit=dev --ignore-scripts --no-fund --no-audit` e o Chromium com `node node_modules/playwright/cli.js install chromium`. Registrar o que estiver bloqueado.
2. **Preparar os perfis.** Declarar `profiles` no `targets.json` e gerar a sessão de cada perfil com `node scripts/login.mjs --targets <targets.json> --profile <id> --out <arquivo>`. A saída fica fora da pasta da skill e fora da pasta de resultados. Credenciais vêm de variáveis de ambiente.
3. **Reconhecer as telas.** Fazer uma coleta de reconhecimento em pasta descartável, ler os retratos do DOM em `snapshots/` e só então escrever o `targets.json` com seletores reais, estados, perfis, jornadas, `module` e `title`. Incluir os estados que provocam mensagens de erro, sucesso, confirmação e estado vazio, conforme [mensagens.md](references/mensagens.md).
4. **Derivar o contrato do design system.** Ler as fontes nativas e escrever o `design-system.audit.json`, com *tokens* de código (`tokenFiles`, `tokenRoots`), *tokens* de documentação com `origin` e `reviewed`, contratos de componente e `presenceRules`.
5. **Coletar.** `node scripts/audit.mjs --design-system <contrato> --targets <targets.json> --output <pasta-da-coleta>`. Ler as linhas de cobertura com `failed` ou `partial-state` antes de seguir. A coleta grava, em cada captura, o inventário de mensagens em `messageList` e os achados automáticos de mensagem.
6. **Clonar e localizar.** Clonar os repositórios em modo somente leitura conforme [azure-devops.md](references/azure-devops.md) e listar candidatos com `node scripts/locate.mjs --audit <coleta>/audit.json --source <repositório> --output <candidatos.json>`. Abrir cada candidato e confirmar a linha antes de registrá-la.
7. **Escrever o parecer e as localizações.** Para cada tela, estado e passo de jornada, ler a captura, o retrato do DOM, os achados da coleta e os [roteiros das heurísticas](references/heuristicas/README.md). Ler também o inventário de mensagens e as [diretrizes de mensagem](references/mensagens.md). Gravar `parecer.json` conforme [parecer.md](references/parecer.md), `rubrica-mensagens.json` com a pontuação de cada mensagem de erro e de aviso e `localizacoes.json` com os achados confirmados no código.
8. **Finalizar.** `node scripts/finalize.mjs --input <coleta>/audit.json --review parecer.json --messages rubrica-mensagens.json --locations localizacoes.json --client-profile <perfil> --output <pasta-final>`. A pasta final precisa ser nova.
9. **Verificar o relatório.** Abrir `report.html` em navegador local e conferir filtros, teclado, troca de telas e passos e ausência de erro de JavaScript.
10. **Oferecer a publicação.** Com a ferramenta de Artifact disponível, oferecer a publicação do `report.html`, de até 16 MB, e publicar somente com o aceite de quem pediu.
11. **Entregar o resumo.** Informar cobertura, contagem por fila, limitações e caminhos dos arquivos.

## Regras da coleta

- Cenários usam seletores do DOM real, seletores de prontidão e expectativas, sem pausas fixas e sem ações de negócio inventadas.
- Jornadas que gravam dados declaram `allowWrites: true`, e cada passo que grava declara `writes: true`. A marcação é declarativa e não impede uma gravação não declarada, por isso o `targets.json` é revisado antes da coleta.
- Sessão expirada aparece como cobertura `failed` com a mensagem de login necessário, quando `loginURLPattern` estiver declarado. A verificação acontece na abertura da tela, depois de cada passo de estado ou de jornada e antes de cada captura. Cenário com falha nunca é contado como avaliado.
- Credenciais, `storageState`, cookies e tokens ficam fora do pacote e da pasta de resultados. Capturas com dados pessoais usam `maskSelectors`.
- Telas com `kind: "design-system"` avaliam amostras oficiais do design system com os mesmos contratos da aplicação.

## Regras do parecer

- Todo item segue a cadeia de orientação: observado, interpretação, heurística, outras explicações, proposta, como validar e para aprender.
- Todo item é hipótese, salvo quando cita um achado medido e confirmado da coleta com `measured: true`. A interpretação sobre o efeito na pessoa continua sendo previsão.
- A severidade do parecer usa `usabilitySeverity` com `critico`, `alto`, `medio` ou `baixo`. A severidade das verificações automáticas permanece em `severity`.
- Item sobre mensagem informa `messageKind` e `messageGuidelines` com os ids de [mensagens.md](references/mensagens.md). Nota igual ou menor que 2 na rubrica exige comentário com o que foi observado.
- Cada item aponta tela, estado ou passo, perfil, viewport e região existentes na coleta. A finalização recusa o parecer que cita algo inexistente.
- A região `{selector}` usa um seletor copiado do retrato do DOM da mesma captura. Contêiner ou trecho que não aparece no retrato usa região retangular `{x, y, width, height}`.
- Nenhum item afirma comportamento de usuário sem dado, e nenhuma URL, captura, medição ou norma é fabricada.

## Saídas

A pasta final contém `report.html`, `audit.json`, `findings.csv`, `summary.md`, `teste-com-usuarios.md`, `screens/` e `snapshots/`.

O relatório organiza os achados por módulo e tela, com a captura anotada, o painel do achado e quatro filas de esforço:

| Fila | Critério |
| --- | --- |
| Hipóteses para testar | Hipótese sem medição que a confirme |
| Sem origem no código | Achado sem arquivo e linha |
| Correções rápidas | Confirmado, localizado, complexidade baixa e natureza restrita a CSS, atributo HTML ou conteúdo |
| Decisões de design | Todos os demais |

O relatório traz ainda a seção de mensagens exibidas, com o inventário por tela e a rubrica de mensagens de erro quando ela foi preenchida.

O `teste-com-usuarios.md` reúne as hipóteses da primeira fila por módulo, no formato de entrada do prompt de teste de usabilidade. A skill não verifica acessibilidade WCAG e o relatório não atribui nota universal de usabilidade. Para acessibilidade, usar uma ferramenta específica, como o axe-core, em avaliação separada.

## Perfil do cliente

Material de um cliente específico (viewports contratuais, regras semânticas, exemplos de achados e modelo do roteiro de teste com usuários) fica em uma pasta de perfil fora do pacote, passada por `--client-profile` e descrita em [perfil-cliente.md](references/perfil-cliente.md).

Esta skill não incorpora documentos de clientes. Nenhum arquivo de cliente é copiado para dentro da pasta da skill, das referências ou dos exemplos, e os exemplos do pacote usam apenas produtos fictícios.

## Exemplo de pedido no Claude Code

```text
/audit-ui-design-system
Avaliação heurística de usabilidade e consistência entre telas do módulo de metas.
Design system: /repositorios/design-system e https://ds.exemplo/documentacao
Telas: https://homologacao.exemplo/metas e https://homologacao.exemplo/metas/nova
Jornada: cadastrar uma meta e salvar, gravação autorizada em homologação
Perfis: gestor e colaborador, login por SSO
Código: https://dev.azure.com/organizacao/projeto/_git/portal, token em AZDO_TOKEN
Perfil do cliente: /clientes/perfil-do-cliente
Resultados em ~/avaliacoes/2026-10-metas/
```

Com esse pedido, o Claude abre o navegador visível para o login de cada perfil, reconhece as duas telas, escreve o `targets.json` com a jornada autorizada, executa a coleta, clona o repositório em modo somente leitura, escreve o parecer com os roteiros, finaliza em `~/avaliacoes/2026-10-metas/final/` e oferece a publicação do relatório.
