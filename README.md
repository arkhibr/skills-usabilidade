# Skills de usabilidade para o Claude

Este repositório reúne skills do Claude para avaliação de usabilidade de aplicações web. A primeira skill publicada é a `audit-ui-design-system`, que executa a avaliação heurística de telas e jornadas reais, com perfis de usuário autenticados, e entrega um relatório HTML autocontido com a evidência de cada achado.

A skill foi construída para equipes de produto, design e engenharia que precisam de uma avaliação repetível, com critérios explícitos e rastreáveis. Cada achado indica a tela, o estado, o perfil, a região da captura, a heurística aplicada e, quando há acesso ao código, o arquivo e a linha que originam o problema.

![Esteira da avaliação em cinco etapas: coleta e localização por scripts determinísticos, parecer e confirmação no código feitos pelo Claude, e finalização por script que valida os achados e gera report.html, audit.json, findings.csv e teste-com-usuarios.md.](docs/imagens/esteira-da-avaliacao.png)

## Conteúdo

| Pasta ou arquivo | Conteúdo |
| --- | --- |
| [`skills/audit-ui-design-system/`](skills/audit-ui-design-system/) | A skill completa: `SKILL.md`, scripts, app local, instaladores, referências e exemplos de contrato. |
| [`exemplos/`](exemplos/) | Exemplos de cenário com estados de mensagem, de item do parecer e de rubrica de mensagens. |
| [`docs/imagens/`](docs/imagens/) | Figuras deste README em SVG e PNG e o gerador `gerar_figuras.py`. |
| [`LICENSE`](LICENSE) | Licença MIT. |

## O que a skill faz

### Avaliação heurística com as 10 heurísticas de Nielsen

A skill aplica as dez heurísticas de usabilidade de Jakob Nielsen a cada tela, estado e passo de jornada coletado. Cada heurística tem um roteiro próprio em [`references/heuristicas/`](skills/audit-ui-design-system/references/heuristicas/README.md), com o que observar na tela, o que conferir no código, a evidência a registrar, as interpretações equivocadas comuns e um exemplo de achado completo.

Todo achado do parecer segue a mesma cadeia de orientação: observado, interpretação, heurística, outras explicações, proposta, como validar e para aprender. A finalização recusa o achado que tem algum elo vazio, que cita uma tela ausente da coleta ou que aponta um seletor inexistente na captura.

![Cadeia de orientação de um achado da heurística 6 na tela de edição de meta, com os sete elos preenchidos: observado, interpretação, heurística, outras explicações, proposta, como validar e para aprender.](docs/imagens/cadeia-do-achado.png)

### Análise de mensagens com as diretrizes do Nielsen Norman Group

A skill inventaria, em cada captura, as mensagens exibidas à pessoa: erro, aviso, sucesso, informação, confirmação, estado vazio e carregamento. O inventário registra o texto, o tipo, a forma de exibição, os botões da mensagem e o campo associado, além dos campos marcados com erro que não têm texto explicativo.

A análise de mensagens usa três mecanismos:

1. **Verificações automáticas.** Dez regras apontam padrões observáveis, como código técnico na mensagem, frase genérica do tipo "Ocorreu um erro", termo que culpa a pessoa, erro exibido em notificação temporária, campo com erro sem texto, diálogo de confirmação com botões Sim e Não e estado vazio sem caminho para a próxima ação. Os achados saem como "para revisão", e o parecer decide se o padrão prejudica a pessoa naquele contexto.
2. **Diretrizes citáveis.** Trinta diretrizes de mensagem, cada uma com um identificador (por exemplo, `E-C3` para orientação construtiva em mensagem de erro), são citadas pelos achados do parecer e aparecem no relatório.
3. **Rubrica de mensagens de erro.** Cada mensagem de erro e de aviso recebe nota de 1 a 4 em cada uma das 12 diretrizes do *Error Messages Scoring Rubric*, e a média vira um conceito de A a D por mensagem, por diretriz e no total.

O catálogo das diretrizes, os critérios da rubrica e o modo de provocar as mensagens na coleta estão em [`references/mensagens.md`](skills/audit-ui-design-system/references/mensagens.md).

![Inventário de mensagens examinado por três mecanismos: dez verificações automáticas que geram achados para revisão, trinta diretrizes citáveis divididas em erro, notificação, confirmação, estado vazio e formulário, e a rubrica de doze diretrizes que converte a nota média em conceito de A a D.](docs/imagens/analise-de-mensagens.png)

### Consistência entre telas e aderência ao design system

A skill compara os estilos calculados pelo navegador de elementos equivalentes em todas as telas avaliadas, como cor, fundo, borda, raio, fonte e altura, e confronta as variantes com os *tokens* do design system. A medição sustenta a heurística 4, consistência e padrões. Com o design system informado, a skill também verifica contratos de componente, como variantes e atributos permitidos, e o uso dos componentes oficiais no código.

### Localização no código

Com um repositório local ou do Azure DevOps informado, a skill clona o código em modo somente leitura, lista os arquivos e linhas candidatos para cada achado e registra apenas a linha que o Claude confirmou lendo o arquivo.

### Relatório e roteiro de teste com usuários

A finalização gera um relatório HTML autocontido, sem CDN nem telemetria, com a captura anotada de cada tela, o painel do achado, as mensagens exibidas, as inconsistências medidas, a cobertura e as limitações. Os achados são distribuídos em quatro filas de esforço:

| Fila | Critério |
| --- | --- |
| Correções rápidas | Problema confirmado, localizado no código, de baixa complexidade e restrito a CSS, atributo HTML ou conteúdo. |
| Decisões de design | Mudança em *token* global, componente compartilhado, estrutura, comportamento ou divergência sem regra oficial. |
| Hipóteses para testar | Previsão do avaliador sem medição que a confirme. |
| Sem origem no código | Problema confirmado ou para revisão que ainda não tem arquivo e linha. |

![Árvore de decisão das filas de esforço: hipótese vai para Hipóteses para testar, achado sem arquivo e linha vai para Sem origem no código, achado confirmado de baixa complexidade restrito a CSS, atributo HTML ou conteúdo vai para Correções rápidas, e os demais vão para Decisões de design.](docs/imagens/filas-de-esforco.png)

As hipóteses são convertidas no arquivo `teste-com-usuarios.md`, que serve de entrada para um teste de usabilidade com pessoas usuárias.

## O que a skill não faz

- **Acessibilidade.** A skill não verifica conformidade com a WCAG. A avaliação de acessibilidade deve ser feita em separado, com ferramenta automática, como o axe-core, e revisão humana próprias.
- **Teste com usuários.** Os achados heurísticos são previsões do avaliador até que um teste com pessoas usuárias os confirme ou descarte.
- **Telas e estados fora do pedido.** Telas, perfis, estados e tamanhos de tela não declarados ficam fora do relatório. Mensagens de erro, sucesso e estado vazio só entram quando o cenário declara o estado que as exibe.
- **Estimativa em horas.** A complexidade de cada correção é uma estimativa de natureza e alcance, sem conversão em horas.
- **Chamada a serviços externos.** Os scripts não chamam a API da Anthropic, outro modelo de IA ou serviço comercial. A interpretação e o parecer são feitos pelo Claude que executa a skill.

## Requisitos

- Claude Code instalado e com login, para o uso completo com navegador, login e acesso ao código.
- Node.js 24 ou superior. Os instaladores de Mac e Windows baixam o Node.js oficial, com verificação de checksum, quando ele não está presente.
- Chromium do Playwright, instalado automaticamente pelos instaladores.
- Acesso de rede à aplicação avaliada e, para localizar achados no código, acesso de leitura ao repositório.

## Instalação

### Mac

```bash
git clone https://github.com/marco-mendes/skills-usabilidade.git
cd skills-usabilidade/skills/audit-ui-design-system
./instalar-mac.command
```

O instalador baixa o Node.js 24 quando ele falta, copia a skill para `~/.claude/skills/audit-ui-design-system` e instala as dependências de execução e o Chromium, sem exigir Homebrew nem permissão de administrador. A opção `--verificar` confere Node.js, dependências, Chromium e Claude Code sem instalar nada, e o bloqueio do macOS ao arquivo baixado se resolve com `xattr -dr com.apple.quarantine .` executado na pasta da skill.

### Windows

Clonar o repositório e executar `skills\audit-ui-design-system\instalar-windows.cmd` com duplo clique ou pelo terminal. O instalador baixa o Node.js portátil quando ele falta, sem exigir administrador, copia a skill para `%USERPROFILE%\.claude\skills\audit-ui-design-system` e instala as dependências e o Chromium. O Claude Code no Windows requer o Git for Windows.

### Instalação manual

```bash
cp -R skills/audit-ui-design-system ~/.claude/skills/
cd ~/.claude/skills/audit-ui-design-system
npm ci --omit=dev --ignore-scripts --no-fund --no-audit
node node_modules/playwright/cli.js install chromium
```

Para instalar a skill apenas em um projeto, copiar a pasta para `.claude/skills/audit-ui-design-system/` dentro do projeto.

### Claude na web

O pacote para envio em *Customize* e *Skills* é gerado com `python3 scripts/package.py` a partir da pasta da skill. Na web, sem navegador local nem acesso a sites autenticados, a skill se limita a revisar uma coleta já produzida, conforme [`references/claude.md`](skills/audit-ui-design-system/references/claude.md).

## Formas de uso

![Quatro formas de uso: conversa no Claude Code, app local e execução manual cobrem navegador, login e código, e o Claude na web se limita a revisar uma coleta já produzida.](docs/imagens/formas-de-uso.png)

### Conversa no Claude Code

A forma mais simples é chamar a skill e responder à entrevista. O Claude confere o ambiente, pergunta o que falta, abre um navegador visível para o login de cada perfil e devolve o resumo ao final.

```text
/audit-ui-design-system
Avaliação heurística do módulo de metas na homologação, com foco nas mensagens de erro do cadastro.
Telas: https://homologacao.exemplo/metas e https://homologacao.exemplo/metas/nova
Estados de mensagem: envio com peso acima de 100, busca sem resultado e diálogo de exclusão
Jornada: cadastrar uma meta e salvar, gravação autorizada em homologação
Perfis: gestor e colaborador, login por SSO
Design system: /repositorios/design-system
Código: /repositorios/portal
Resultados em ~/avaliacoes/2026-12-metas/
```

### App local

```bash
cd ~/.claude/skills/audit-ui-design-system
npm start -- --saida ~/avaliacoes-heuristicas
```

O app abre uma tela de parametrização no navegador, executa a esteira completa com o botão "Executar", inclusive as etapas que usam o Claude Code, e grava os relatórios em uma pasta de saída com um portal das avaliações. A aba Metodologia explica o método para quem lê os relatórios, e os requisitos, as etapas da esteira e os limites do app estão em [`references/app.md`](skills/audit-ui-design-system/references/app.md).

### Execução manual, passo a passo

A execução manual permite controlar cada etapa. Os comandos completos estão em [`references/fluxo.md`](skills/audit-ui-design-system/references/fluxo.md).

```bash
# Coleta determinística: capturas, retratos do DOM, mensagens e consistência
node scripts/audit.mjs --design-system design-system.audit.json --targets targets.json --output coleta

# Candidatos de localização no código
node scripts/locate.mjs --audit coleta/audit.json --source /repositorios/portal --output candidatos.json

# O Claude escreve parecer.json, rubrica-mensagens.json e localizacoes.json

# Finalização: valida, classifica, atribui as filas e gera o relatório
node scripts/finalize.mjs --input coleta/audit.json --review parecer.json \
  --messages rubrica-mensagens.json --locations localizacoes.json --output final
```

### Exemplos

| Arquivo | Conteúdo |
| --- | --- |
| [`exemplos/targets-com-estados-de-mensagem.json`](exemplos/targets-com-estados-de-mensagem.json) | Cenário com estados que provocam erro de validação, busca sem resultado, diálogo de exclusão e mensagem de sucesso. |
| [`exemplos/parecer-item-de-mensagem.json`](exemplos/parecer-item-de-mensagem.json) | Item do parecer sobre uma mensagem de erro, com `messageKind` e `messageGuidelines`. |
| [`exemplos/rubrica-mensagens.json`](exemplos/rubrica-mensagens.json) | Pontuação de uma mensagem de erro nas 12 diretrizes da rubrica, com os comentários exigidos para notas baixas. |
| [`assets/targets.example.json`](skills/audit-ui-design-system/assets/targets.example.json) | Cenário completo com perfis, estados e jornada. |
| [`assets/design-system.example.json`](skills/audit-ui-design-system/assets/design-system.example.json) | Contrato de design system com *tokens*, componentes e regras de presença. |
| [`assets/parecer.example.json`](skills/audit-ui-design-system/assets/parecer.example.json) | Parecer com itens das heurísticas 1, 4 e 9. |

Os exemplos usam um sistema fictício de gestão de metas. Os nomes de tela, perfil e seletor ilustram o formato e precisam ser trocados pelos da aplicação avaliada.

## Saídas

| Arquivo | Conteúdo |
| --- | --- |
| `report.html` | Relatório navegável e autocontido, com filtros por fila, heurística, perfil, módulo, severidade e tipo de evidência. |
| `audit.json` | Todos os achados, a cobertura, o inventário de mensagens e a rubrica, em formato estruturado. |
| `findings.csv` | Planilha de achados para importação em ferramenta de gestão. |
| `summary.md` | Resumo com a contagem por fila, as mensagens inventariadas e a rubrica. |
| `teste-com-usuarios.md` | Hipóteses convertidas em entrada para o teste com pessoas usuárias. |

## Princípios de evidência

- **Três tipos de evidência.** Confirmado, quando uma regra ou medição mostrou o problema. Para revisão, quando o resultado automático é inconclusivo. Hipótese, quando é previsão do avaliador. Nenhuma hipótese é promovida a fato sem medição ou teste.
- **Duas réguas de severidade.** A severidade heurística (crítico, alto, médio e baixo) é previsão do avaliador e fica separada da severidade das verificações automáticas.
- **Nada inventado.** Nenhum achado afirma comportamento de usuário sem dado, e nenhuma URL, captura, medição ou norma é fabricada.
- **Dados protegidos.** Credenciais, sessões e cookies ficam fora do pacote e da pasta de resultados. Elementos com dados pessoais são mascarados nas capturas e no inventário.

![Três tipos de evidência, confirmado, para revisão e hipótese, com a promoção da hipótese a confirmado por medição, e as duas réguas de severidade lado a lado: crítico, alto, médio e baixo para a previsão do avaliador e critical, serious, moderate e minor para as verificações automáticas.](docs/imagens/evidencia-e-severidade.png)

## Bases conceituais

### Avaliação heurística

- Nielsen, J. (1994). Enhancing the explanatory power of usability heuristics. *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI '94)*, p. 152-158. https://doi.org/10.1145/191666.191729
- Nielsen, J. e Molich, R. (1990). Heuristic evaluation of user interfaces. *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI '90)*, p. 249-256. https://doi.org/10.1145/97243.97281
- Nielsen Norman Group. *10 Usability Heuristics for User Interface Design*. https://www.nngroup.com/articles/ten-usability-heuristics/
- Nielsen Norman Group. *How to Conduct a Heuristic Evaluation*. https://www.nngroup.com/articles/how-to-conduct-a-heuristic-evaluation/
- Harley, A. (2018). *Visibility of System Status*. Nielsen Norman Group. https://www.nngroup.com/articles/visibility-system-status/

### Mensagens

- Neusesser, T. e Sunwall, E. (2023). *Error-Message Guidelines*. Nielsen Norman Group. https://www.nngroup.com/articles/error-message-guidelines/
- Neusesser, T. e Sunwall, E. (2023). *An Error Messages Scoring Rubric*. Nielsen Norman Group. https://www.nngroup.com/articles/error-messages-scoring-rubric/
- Kaplan, K. (2022). *Hostile Patterns in Error Messages*. Nielsen Norman Group. https://www.nngroup.com/articles/hostile-error-messages/
- Krause, R. (2019). *10 Design Guidelines for Reporting Errors in Forms*. Nielsen Norman Group. https://www.nngroup.com/articles/errors-forms-design-guidelines/
- Flaherty, K. (2024). *Indicators, Validations, and Notifications: Pick the Correct Communication Option*. Nielsen Norman Group. https://www.nngroup.com/articles/indicators-validations-notifications/
- Nielsen, J. (2018). *Confirmation Dialogs Can Prevent User Errors (If Not Overused)*. Nielsen Norman Group. https://www.nngroup.com/articles/confirmation-dialog/
- Fessenden, T. (2017). *Modal & Nonmodal Dialogs: When (& When Not) to Use Them*. Nielsen Norman Group. https://www.nngroup.com/articles/modal-nonmodal-dialog/
- Kaplan, K. (2021). *Designing Empty States in Complex Applications: 3 Guidelines*. Nielsen Norman Group. https://www.nngroup.com/articles/empty-state-interface-design/

### Design system e *tokens*

- Design Tokens Community Group. *Design Tokens Format Module*. https://www.designtokens.org/tr/drafts/format/

### Ferramentas

- Playwright, navegador automatizado e capturas. https://playwright.dev/
- Babel Parser, análise de JSX e TSX. https://babeljs.io/docs/babel-parser
- PostCSS, análise de CSS e de *tokens*. https://postcss.org/
- Claude Code, ambiente de execução das skills. https://code.claude.com/docs/en/skills

## Desenvolvimento

```bash
cd skills/audit-ui-design-system
npm ci
npm test
```

Os testes de navegador usam o Chromium do Playwright e são pulados quando ele não está instalado. O axe-core é dependência apenas de desenvolvimento, usada pelos testes para verificar a acessibilidade do próprio `report.html`, e fica fora da instalação para uso feita com `npm ci --omit=dev`.

## Licença

MIT. Ver [`LICENSE`](LICENSE).
