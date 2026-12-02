# App local de avaliação

O app reúne em uma ferramenta o que antes eram três peças: o formulário de pedido, a escuta agendada e a execução da skill. Ele roda na máquina de quem avalia, parametriza a avaliação, executa a esteira completa com o botão "Executar" e grava HTMLs autocontidos numa pasta de saída. O resultado abre no navegador por duplo clique, sem servidor e sem o Claude.

## Requisitos

No Mac, `instalar-mac.command` (duplo clique no Finder ou `./instalar-mac.command` no Terminal) faz tudo sem Homebrew nem administrador: baixa o Node.js 24 oficial, com checksum, para `~/.audit-ui-design-system/node` quando falta, põe-no no `PATH` (`~/.zprofile` e `~/.zshrc`), copia a skill para `~/.claude/skills/audit-ui-design-system` e roda o `app/instalar.mjs`. Se o macOS bloquear o arquivo baixado, rode `xattr -dr com.apple.quarantine <pasta da skill>`. `--simular` mostra o plano sem alterar nada e `--verificar` só confere.

No Windows, `instalar-windows.cmd` (duplo clique ou no terminal) faz tudo: baixa o Node.js 24 portátil do nodejs.org, com checksum e sem administrador, para `%LOCALAPPDATA%\audit-ui-design-system\node` quando falta, põe-no no `PATH` do usuário, copia a skill para `%USERPROFILE%\.claude\skills\audit-ui-design-system` e roda o `app\instalar.mjs`. Opções: `-Verificar` só confere, `-SemCopiar` usa a pasta atual, `-Destino <pasta>` muda o destino. O Claude Code no Windows precisa do Git for Windows. As sessões ficam em `%USERPROFILE%\sessoes-avaliacao`, protegidas pelas permissões do perfil do usuário, já que o `chmod 600` não existe no Windows.

O instalador `node app/instalar.mjs` (ou `npm run instalar`) confere os itens abaixo e instala as dependências e o Chromium. Node.js e Claude Code ficam por conta de quem usa. Com `--verificar` ele só confere.

- Node.js 24 ou superior e as dependências instaladas (`npm ci --omit=dev --ignore-scripts --no-fund --no-audit`).
- Chromium do Playwright (`node node_modules/playwright/cli.js install chromium`), ou `AUDIT_BROWSER_EXECUTABLE` apontando para um Chromium local.
- Claude Code instalado e com login (`claude` no PATH ou `AUDIT_CLAUDE_BIN`). O app chama `claude -p` em dois pontos da esteira e não usa chave de API.
- Acesso de rede à aplicação avaliada. Para localizar achados no código, `AZDO_TOKEN` com escopo de leitura do Azure DevOps.

## Iniciar

```bash
npm start -- --saida ~/avaliacoes-heuristicas
```

O app escuta somente em `127.0.0.1`, abre o navegador na tela de parametrização e imprime a URL. A tela tem duas abas: **Avaliação**, com o formulário, o andamento e o histórico, e **Metodologia**, com o racional das 10 heurísticas, os tipos de evidência, a cadeia de orientação, a escala de severidade, as filas de esforço, como a ferramenta opera e seus limites. A execução em curso continua ao trocar de aba. A pasta de saída padrão é `~/avaliacoes-heuristicas/`. Se a porta 3737 estiver ocupada, usa a primeira livre entre as 10 seguintes. Recusa requisições com `Host` diferente de `localhost` ou `127.0.0.1`.

## Fluxo da execução

| Etapa | O que acontece |
| --- | --- |
| Ambiente | Confere Node, Chromium, `claude` com login, endereço base e escrita na pasta de saída |
| Login | Login manual assistido: o app abre um navegador visível por perfil, a pessoa entra e clica em "Concluí o login" na tela |
| Exploração | Opcional. Rastreia menus e links e grava o mapa de navegação |
| Reconhecimento | Coleta rápida das telas, depois o Claude escreve `targets.json` e `design-system.audit.json` |
| Coleta | `audit.mjs`, determinística |
| Busca no código | Clone somente leitura e `locate.mjs`, só com repositório informado |
| Parecer | O Claude escreve `parecer.json`, `rubrica-mensagens.json` e `localizacoes.json` |
| Finalização | `finalize.mjs` valida o parecer e a rubrica de mensagens e gera o relatório |
| Portal | Regenera o `index.html` da raiz da saída, com as abas Avaliações e Metodologia |

O reconhecimento segue redirecionamentos (por exemplo `www` para o domínio sem `www`) e grava o endereço final em `expectedURL`. Se ele não avaliar nenhuma tela, a execução bloqueia na hora com o erro da coleta, sem chamar o Claude.

Política de erro: falha antes da coleta bloqueia a execução. Falha na busca no código vira aviso e a esteira segue. Se a finalização recusar o parecer, o Claude corrige uma vez, e uma segunda recusa bloqueia a execução preservando a coleta. Linhas de coleta com falha entram como limitação. O botão "Cancelar" encerra o `claude`, o Chromium e os processos filhos. Execução interrompida, bloqueada ou cancelada não é retomada: "Usar estes parâmetros" carrega o pedido no formulário para uma nova execução, porque `audit.mjs` e `finalize.mjs` exigem pasta nova.

## Exploração do site

Com **Explorar o site pela navegação** ligado, o app descobre as telas sozinho, em vez de depender de uma lista de rotas. Dois parâmetros, ajustáveis na tela: **profundidade** (1 a 6, padrão 3) e **máximo de telas** (1 a 100, padrão 25). Cada tela custa de 1 a 2 minutos de coleta e parecer.

- **Como percorre:** em largura, a partir do endereço base logado como o primeiro perfil. Segue links internos, expande menus e submenus (`aria-expanded`, dropdown) e testa abas e itens de menu sem `href`: clique que muda a URL vira tela, clique que só troca o conteúdo vira estado da tela, com o caminho de cliques.
- **O que não visita:** links de sair, excluir, remover ou apagar, outro site, arquivos (PDF, planilhas, imagens) e esquemas não web. Query string e âncora são ignoradas na deduplicação.
- **Amostragem:** telas do mesmo molde (`/metas/12`, `/metas/13`) entram uma vez. Lista de conteúdo com mais de 8 irmãos fora do menu entra por amostra de 3. Links do menu entram todos, limitados pelo máximo de telas. Telas mais rasas vêm primeiro.
- **Saída:** `mapa-navegacao.json` e `mapa-navegacao.md` na pasta da execução, o segundo também em `final/`, com a árvore de navegação e o que foi pulado, por motivo. O registro da tela mostra a árvore.
- **Papel do Claude:** o mapa define as telas. O Claude mantém todas, pode ajustar módulo e título, e escreve as jornadas usando os caminhos de cliques do mapa. O app devolve ao `targets.json` qualquer tela do mapa que ele omita e usa como id da tela o campo `idTela` do mapa.
- **Telas informadas à mão:** com a exploração ligada, entram como pontos de partida extras.
- **Limites:** só enxerga o que há em links, menus ARIA, abas e itens de menu. Tela alcançada por outro gesto (arrastar, atalho de teclado, busca) fica fora. Com vários perfis, explora com o primeiro.

## O que o Claude pode fazer

O app roda todos os scripts. O Claude chamado pela esteira recebe só as ferramentas `Read`, `Write`, `Glob` e `Grep`, sem Bash e sem servidores MCP (`--tools`, `--disallowedTools Bash`, `--strict-mcp-config`), e só grava na pasta da execução. A pasta da skill, a fonte local do design system e o perfil do cliente são somente leitura (regras `Write` e `Edit` negadas para elas), porque o Claude lê conteúdo não confiável, o DOM do site avaliado, e não pode reescrever os scripts que o app executa em seguida. Cada chamada grava a transcrição em `<execução>/log/`.

O motivo da restrição explícita: `--allowedTools` sozinho só pré-aprova ferramentas, e permissões já concedidas no usuário liberariam Bash.

## Credenciais e sessões

- O login é manual e assistido: o app não coleta usuário nem senha. A pessoa entra no navegador que o app abre, com o método que o sistema exigir, e o app grava só a sessão resultante. O pedido recusa qualquer campo chamado `senha`, `password`, `token` ou `secret`.
- O login vem antes do reconhecimento, então as telas protegidas são reconhecidas e coletadas já logadas. O contrato do Claude declara os perfis só pelo id; o app define a sessão e remove qualquer passo de login que o Claude escreva. Perfis aceitam só letras, números, hífen e sublinhado.
- As sessões ficam em `~/sessoes-avaliacao/<perfil>.json`, com permissão `0600`, fora da skill e da pasta de saída. Uma sessão com menos de 12 horas é reaproveitada.
- Nada disso entra em `pedido.json`, no log ou na saída.
- O token do Azure DevOps vai ao `git` só por variáveis de ambiente do processo, limitado ao host `dev.azure.com`, e nunca em argumento de linha de comando. O campo repositório aceita apenas URL `https://dev.azure.com/...` ou caminho local absoluto, e repositório local não usa token.
- O clone do código do cliente fica em `<execução>/codigo/` durante a execução e é apagado ao fim, em qualquer desfecho.
- O servidor local recusa `Host` e `Origin` que não sejam `localhost` ou `127.0.0.1` e exige `content-type: application/json` nos POSTs, o que impede que uma página aberta em outra aba dispare execuções.

## Pasta de saída

```
<saída>/
  index.html            portal com duas abas: Avaliações (lista) e Metodologia
                        (método, heurísticas, evidência, severidade, filas e limites)
  <id>/
    index.html          relatório, cópia de final/report.html
    pedido.json         parâmetros usados
    estado.json         status, etapa, bloqueios e avisos
    final/              report.html, audit.json, findings.csv, summary.md,
                        teste-com-usuarios.md, screens/, snapshots/
    coleta/             coleta determinística (audit.json, screens/, snapshots/)
    reconhecimento/     coleta descartável usada para escrever o targets.json
    mapa-navegacao.json, mapa-navegacao.md   (com a exploração ligada)
    targets.json, design-system.audit.json, parecer.json, localizacoes.json,
    candidatos.json     candidatos de localização no código, quando há repositório
    log/                transcrição de cada chamada ao Claude e eventos.jsonl
```

O relatório e o portal da raiz não carregam recurso externo e abrem por `file://`. O portal é regerado quando o app sobe e ao fim de cada execução, e o `como-funciona.html` da versão anterior é removido. A aba Metodologia vale também com a lista vazia, e `index.html#metodologia` ou `#d-severidade` abre direto nela.

## Limites desta versão

- O alvo "somente o repositório" fica fora: a coleta exige telas.
- A análise de imports JSX e TSX (`audit.mjs --source`) não roda, porque o clone acontece depois da coleta.
- Uma execução por vez.
