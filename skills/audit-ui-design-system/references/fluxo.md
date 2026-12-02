# Fluxo de execução em duas fases

A avaliação tem duas fases separadas por trabalho do Claude: a coleta (`scripts/audit.mjs`) é determinística e roda no navegador, e a finalização (`scripts/finalize.mjs`) incorpora o parecer heurístico e as localizações no código escritos pelo Claude para gerar o relatório final. A opção `--review` foi retirada de `audit.mjs` na versão 2.0.0, e o parecer só entra pela finalização.

Todos os comandos rodam a partir da pasta da skill. As pastas de trabalho (sessões, código clonado, coleta e resultado final) ficam fora da pasta da skill.

## 1. Verificar o ambiente

- Node.js 24 ou superior (`node --version`) e dependências instaladas com `npm ci --omit=dev --ignore-scripts --no-fund --no-audit`.
- Chromium do Playwright (`node node_modules/playwright/cli.js install chromium`) ou `AUDIT_BROWSER_EXECUTABLE` apontando para um Chromium local.
- Acesso de rede à homologação e às variáveis de ambiente das credenciais dos perfis.
- Token de leitura do Azure DevOps em `AZDO_TOKEN`, quando houver localização no código.

O que estiver bloqueado é registrado no resumo final, e a parte correspondente da avaliação fica de fora, sem simulação de resultado.

## 2. Preparar os perfis

Cada perfil de usuário de teste é declarado em `profiles` no `targets.json`, com `id`, `storageState` e, opcionalmente, `login`. O arquivo de sessão é gerado por `scripts/login.mjs`:

```bash
node scripts/login.mjs --targets /trabalho/targets.json --profile gestor --out ~/sessoes-avaliacao/gestor.json
```

- Sem `login.steps`, o script abre um Chromium visível em `login.url` para que uma pessoa faça o login, inclusive com SSO ou segundo fator, e espera até 10 minutos a URL casar com `login.successURL`.
- Com `login.steps`, o script executa os passos sem janela visível. Senhas vêm de variáveis de ambiente por `valueFromEnv` e nunca aparecem no JSON.
- O arquivo gerado recebe permissão `0600`. O script recusa saída dentro da pasta da skill. A pasta de resultados não é verificada pelo script, então a saída precisa ser escolhida fora dela, por exemplo em `~/sessoes-avaliacao/`.

Os detalhes de `profiles`, `loginURLPattern` e `login.steps` estão em [inputs.md](inputs.md).

## 3. Reconhecer as telas antes de escrever os cenários

Seletores e passos são escritos a partir do DOM real, nunca supostos. Para cada tela indicada:

1. Executar uma coleta de reconhecimento com a tela em estado inicial, em uma pasta descartável.
2. Ler o retrato do DOM em `snapshots/*.json`, que lista papel, nome acessível, seletor estável e caixa de cada elemento relevante.
3. Escolher os seletores de prontidão (`readySelector`), dos passos e das capturas a partir desse retrato.
4. Só então escrever o `targets.json` definitivo, com telas, estados, perfis e jornadas, incluindo os estados que exibem as mensagens da tela, conforme [mensagens.md](mensagens.md).

## 4. Derivar o contrato do design system

O Claude lê as fontes nativas do design system e escreve o `design-system.audit.json`, conforme [inputs.md](inputs.md). Sem design system disponível, usar [design-system.sem-design-system.json](../assets/design-system.sem-design-system.json), que mantém a consistência entre telas e a análise de mensagens e registra a ausência das demais verificações.

## 5. Coletar

```bash
node scripts/audit.mjs \
  --design-system /trabalho/design-system.audit.json \
  --targets /trabalho/targets.json \
  --output /trabalho/coleta
```

Opcionais: `--source /repositorio` para a análise de imports JSX e TSX e `--baseline /anterior/audit.json` para comparação. A pasta `--output` precisa ser nova.

A coleta grava `audit.json`, `report.html`, `summary.md`, `findings.csv`, `screens/` (capturas de página inteira) e `snapshots/` (retratos do DOM). Cada linha de cobertura e cada passo de jornada trazem o inventário de mensagens em `messageList`, e as verificações de mensagem entram como achados `message`. O `report.html` da coleta é preliminar e não contém o parecer. Linhas de cobertura com status `failed` ou `partial-state` são lidas antes de seguir, porque sessão expirada, redirecionamento e seletor inexistente invalidam a captura.

## 6. Clonar o código e buscar candidatos

O clone somente leitura segue [azure-devops.md](azure-devops.md). Com o código em pasta de trabalho, o script de busca lista candidatos de arquivo e linha para cada achado:

```bash
node scripts/locate.mjs --audit /trabalho/coleta/audit.json \
  --source /trabalho/codigo/portal --source /trabalho/codigo/estilos \
  --output /trabalho/candidatos.json --max 10
```

A busca procura, em arquivos ASPX, CSHTML, HTML, TypeScript, JavaScript, CSS, SCSS, C# e VB, o id, as classes e os atributos `data-*` e `name` do seletor, o texto visível do elemento lido do retrato e a cor divergente em hexadecimal ou `rgb()`. Ignora `node_modules`, `bin`, `obj`, `dist`, `.git`, `wwwroot/lib` e arquivos acima de 2 MB. O resultado é uma lista de candidatos por prioridade (id, classe, atributo, texto, cor), e cabe ao Claude abrir o arquivo e confirmar a linha antes de registrá-la.

## 7. Escrever o parecer e as localizações

Para cada tela, estado e passo de jornada, o Claude lê a captura, o retrato do DOM, os achados da coleta, o inventário de mensagens, os [roteiros das heurísticas](heuristicas/README.md) e as [diretrizes de mensagem](mensagens.md), e grava:

- `parecer.json`, com os itens de usabilidade na cadeia de orientação de [parecer.md](parecer.md).
- `rubrica-mensagens.json`, com a nota de cada mensagem de erro e de aviso nas 12 diretrizes da rubrica, conforme [mensagens.md](mensagens.md). Sem mensagem de erro no inventário, o arquivo traz uma lista vazia.
- `localizacoes.json`, com os achados confirmados no código.

## 8. Finalizar

```bash
node scripts/finalize.mjs --input /trabalho/coleta/audit.json \
  --review /trabalho/parecer.json \
  --messages /trabalho/rubrica-mensagens.json \
  --locations /trabalho/localizacoes.json \
  --client-profile /clientes/perfil-do-cliente \
  --output /trabalho/resultado-final
```

`--review`, `--messages`, `--locations` e `--client-profile` são opcionais. A validação acontece antes de qualquer escrita, e qualquer erro interrompe a finalização com a mensagem que cita o índice do item e o campo.

A pasta `--output` precisa ser nova e diferente da pasta da coleta. Ela recebe:

- `audit.json` com os achados da coleta e do parecer, as localizações, a fila de cada achado e, com `--messages`, a rubrica em `messageRubric`.
- `report.html`, relatório autocontido descrito abaixo.
- `summary.md` e `findings.csv`, com a contagem por fila e as colunas `lane`, `heuristic`, `usability_severity`, `profile` e `module`.
- `teste-com-usuarios.md`, roteiro de entrada para o teste com usuários, descrito abaixo.
- Cópias de `screens/` e `snapshots/`.

## 9. Abrir e verificar o relatório

Abrir `report.html` em navegador local, conferir os filtros, a navegação por teclado, a troca de telas e passos e a ausência de erro de JavaScript. Sem navegador disponível, o resumo informa que a verificação visual não foi feita.

## 10. Oferecer a publicação

Quando o ambiente oferece a ferramenta de Artifact do Claude, oferecer a publicação do `report.html` e publicar somente com o aceite de quem pediu a avaliação. Antes de oferecer, confirmar que as capturas não mostram dados pessoais sem máscara (`maskSelectors`). O relatório já respeita o limite de 16 MB por página.

## 11. Entregar o resumo

O resumo final traz a cobertura (telas, perfis, viewports, falhas), a contagem por fila, as limitações e os caminhos dos arquivos gerados.

## Relatório final

O `report.html` é um único arquivo HTML sem CDN, fonte externa ou telemetria, com as capturas embutidas. A organização segue esta ordem:

- Faixa superior com a contagem das quatro filas e filtros por fila, heurística, perfil, módulo, severidade e tipo de evidência.
- Barra lateral com a árvore de módulos e telas, agrupadas pelo campo `module` do `targets.json`, com a contagem de achados.
- Centro com a captura da tela no perfil e na viewport selecionados, marcadores numerados com a cor e o rótulo da fila, e seletor de passo para jornadas.
- Painel do achado com fila, natureza, telas afetadas, título, heurística, severidade, cadeia de orientação, tipo de mensagem e diretrizes citadas, arquivo e linha no código.
- Seções de inconsistências medidas, mensagens exibidas com a rubrica de mensagens de erro, crítica ao design system, cobertura e limitações.

O limite do arquivo é 16 MB. Quando as capturas ultrapassam o limite, a geração converte as imagens para JPEG com qualidade 80, depois 60, e por fim reduz a largura para 1366 px. Se o arquivo ainda exceder 16 MB, a geração falha com a mensagem `Relatório excede 16 MB mesmo após redução das capturas. Reduza o número de telas por execução.` e a avaliação precisa ser dividida em mais de uma execução.

Para regerar `report.html`, `summary.md` e `findings.csv` a partir de um `audit.json` existente, usar `node scripts/render.mjs --input /trabalho/resultado-final/audit.json --output /trabalho/relatorio-regerado`.

## Roteiro de teste com usuários

O arquivo `teste-com-usuarios.md` reúne os achados da fila "Hipóteses para testar" por módulo, no formato de entrada do prompt de teste de usabilidade. Cada módulo recebe a lista de objetivos, as hipóteses no formato "Se proposta, então comportamento esperado, porque interpretação", cada uma seguida da linha "Como validar" com o campo `validation`, as telas e estados, os perfis envolvidos e lacunas marcadas como `[LACUNA: ...]` para tempo de sessão e nível de conhecimento, que o time de UX preenche. O comportamento esperado vem do campo opcional `expectedBehavior` do parecer e, quando ele falta, a hipótese recebe `[LACUNA: comportamento esperado]`. O cabeçalho de cada módulo pode ser trocado pelo `userTestTemplate` do perfil do cliente, descrito em [perfil-cliente.md](perfil-cliente.md).
