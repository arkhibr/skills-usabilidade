# Modo conversa no Claude Code

Neste modo o Claude entrevista a pessoa na própria conversa, grava o pedido, roda a esteira em segundo plano e devolve o resultado. A coleta, o parecer e a finalização são feitos pelo `app/run.mjs`, que chama `claude -p` em etapas de contexto limpo. O Claude da conversa não lê capturas nem escreve o parecer: só conduz a entrevista, repassa o andamento e confirma o login.

Exige o Claude Code em máquina local, porque o navegador e o login são locais. No Claude web esta rota não roda.

## Antes de perguntar

1. Resolver a pasta da skill por `${CLAUDE_SKILL_DIR}`.
2. Instalar o que faltar, sem pedir confirmação extra além da permissão normal do Claude Code para rodar comandos. É o primeiro passo, antes da entrevista, e é idempotente: com tudo pronto não instala nada.

   ```bash
   node ${CLAUDE_SKILL_DIR}/app/instalar.mjs
   ```

   Ele confere Node.js 24 ou superior, npm, as dependências da skill, o Chromium e o Claude Code, e instala as dependências (`npm ci --omit=dev --ignore-scripts`) e o Chromium quando faltam. A saída tem uma linha por item: `OK`, `INSTALANDO`, `INSTALADO` ou `FALTA <item> <como resolver>`, e termina em `PRONTO` ou `PENDENTE`. No Mac, se o Node.js estiver ausente, peça que a pessoa rode `instalar-mac.command`, na pasta da skill, que baixa o Node.js oficial com checksum, copia a skill para `~/.claude/skills` e roda este mesmo instalador. No Windows, se o Node.js estiver ausente, peça que a pessoa rode `instalar-windows.cmd`, na pasta da skill, que baixa o Node.js portátil com checksum, copia a skill para `%USERPROFILE%\.claude\skills` e roda este mesmo instalador. Avise a pessoa em uma frase do que foi instalado, porque o download leva alguns minutos. Em `PENDENTE`, explique cada `FALTA` e pare: Node.js e Claude Code não são instalados por ele, e uma pasta da skill sem permissão de escrita pede que a skill seja copiada para uma pasta gravável.
3. Nunca peça senha, token ou cookie. Se a pessoa os informar na conversa, não use e avise que o login é feito por ela no navegador que o app abre, e que o token do Azure DevOps vai pela variável de ambiente `AZDO_TOKEN`.

## Entrevista

Use `AskUserQuestion` para escolhas fechadas, até 4 perguntas por rodada, e mensagens curtas, uma por vez, para texto livre. Pergunte só o que ainda não foi dito.

**Rodada 1, escolhas fechadas** (uma chamada com 4 perguntas):

| Pergunta | Opções |
| --- | --- |
| Alvo | Aplicação em homologação · Site público |
| Telas | Explorar o site pela navegação (recomendado com mais de 10 rotas) · Só as telas que eu listar |
| Gravação de dados | Não gravar dados · Pode gravar, é ambiente de teste |
| Acesso | Sem login · Com login por perfil |

**Rodada 2, texto livre**, conforme as respostas:

- Nome da avaliação e cliente ou produto. Objetivo, em uma frase: o que a equipe quer decidir com o resultado.
- Endereço base (obrigatório).
- Com exploração: `AskUserQuestion` com os limites. Padrão (profundidade 3, 25 telas) · Rápida (2 níveis, 10 telas) · Ampla (4 níveis, 50 telas). Cada tela custa de 1 a 2 minutos. Outros valores vão em "Other", com profundidade de 1 a 6 e máximo de 1 a 100.
- Sem exploração: as telas, um caminho ou endereço por linha, e as jornadas, descritas como a pessoa usuária as faria. Jornada atravessa páginas: cada página da jornada precisa estar na lista de telas.
- Com login: os nomes dos perfis de teste (letras, números, hífen e sublinhado) e o endereço da página de login, quando diferente do endereço base.
- Design system: fonte (repositório, pacote, documentação ou pasta local), versão e se há regras semânticas escritas. Vazio avalia as heurísticas, as mensagens e a consistência entre telas, sem *token* de referência.
- Repositório do código: URL `https://dev.azure.com/...` ou caminho local absoluto. Vazio dispensa a localização no código.
- Tamanhos de tela: 1366 × 768 (padrão), 1440 × 900, 390 × 844. Pasta do perfil do cliente e observações, se houver.

**Resumo e confirmação.** Mostre o pedido em tabela curta, com a estimativa de tempo (1 a 2 minutos por tela; com exploração, até o máximo de telas), e pergunte com `AskUserQuestion` se pode executar.

## Pedido

Grave o JSON numa pasta de trabalho fora da pasta da skill. Os campos são os da tela de parametrização; os omitidos assumem o padrão.

```json
{
  "nome": "Piloto de metas",
  "cliente": "Cliente Exemplo",
  "objetivo": "Decidir o que corrigir já e o que testar com usuários",
  "alvo": "homologacao",
  "urlBase": "https://homologacao.exemplo.com.br",
  "explorar": true,
  "profundidade": 3,
  "maxTelas": 25,
  "telas": "",
  "jornadas": "",
  "gravacao": "nao",
  "perfis": ["gestor"],
  "loginUrl": "https://homologacao.exemplo.com.br/entrar",
  "designSystem": {"fonte": "", "versao": "", "regras": "nao"},
  "codigo": {"tecnologias": [], "repositorio": ""},
  "viewports": ["1366x768"],
  "perfilCliente": "",
  "observacoes": ""
}
```

Valide antes de executar. Em caso de erro, corrija com a pessoa e valide de novo.

```bash
node ${CLAUDE_SKILL_DIR}/app/run.mjs --validar --pedido <pedido.json>
```

## Execução

Rode em segundo plano (`run_in_background`) e guarde o caminho do arquivo de saída da tarefa:

```bash
node ${CLAUDE_SKILL_DIR}/app/run.mjs --pedido <pedido.json> --saida <pasta-de-resultados>
```

A saída tem uma linha por evento: `EXECUCAO`, `ETAPA <nome> iniciada|concluida|falhou`, `AGUARDANDO_LOGIN`, `FIM` e, no final, o resumo (`BLOQUEIO`, `AVISO`, `CONTAGENS`, `FILAS`, `RELATORIO`, `PORTAL`, `MAPA`). Linhas com recuo são o registro detalhado: não as despeje na conversa.

**Acompanhar.** Use a ferramenta `Monitor` com uma espera até a próxima linha relevante, ou leia o arquivo de saída a cada 30 segundos. No Windows o Bash do Claude Code é o Git Bash, que tem `grep` e `sleep`:

```bash
until grep -q -E "AGUARDANDO_LOGIN|^FIM" <arquivo-de-saida>; do sleep 3; done
```

Informe o andamento em uma linha por etapa concluída.

**Login.** Ao ver `AGUARDANDO_LOGIN perfil=<p> url=<u> sinal=<s>`, avise que uma janela do navegador abriu em `<u>` e pergunte com `AskUserQuestion`: "Entre no perfil `<p>` na janela do navegador e responda quando terminar", com as opções "Concluí o login" e "Cancelar a execução". Ao confirmar, crie o arquivo de sinal com `node ${CLAUDE_SKILL_DIR}/app/run.mjs --sinal <s>`, que funciona em qualquer sistema. Ao cancelar, encerre a tarefa de segundo plano com `TaskStop`. A etapa espera até 15 minutos por perfil, e cada perfil pede uma confirmação.

## Resultado

Ao ler `FIM`, leia as linhas finais.

- **Concluída:** informe as contagens (`CONTAGENS`), a distribuição por fila (`FILAS`), o caminho do relatório (`RELATORIO`), do portal (`PORTAL`) e do mapa de navegação (`MAPA`, quando houver), e repita os `AVISO`. Ofereça abrir o relatório; só abra com o aceite.
- **Bloqueada:** explique cada `BLOQUEIO` em uma frase e proponha a correção, como instalar o Chromium, definir `AZDO_TOKEN` ou corrigir um endereço. Ofereça executar de novo com o ajuste.
- **Cancelada:** diga que a pasta da execução ficou como está e que uma nova execução cria outra pasta.

Nunca simule resultado nem preencha o que a esteira não entregou. Não edite arquivos da skill. Para um caso fora deste roteiro, use o fluxo manual do `SKILL.md`.
