# Parâmetros, fontes nativas e contratos internos

## Entrada da skill

```json
{
  "nativeDesignSystem": {
    "sources": ["/repositorio/design-system", "/exportacoes/tokens.json", "https://ds.exemplo/documentacao"],
    "revision": "versao-ou-commit"
  },
  "targets": {
    "urls": ["https://produto.exemplo/metas"],
    "profiles": ["gestor", "colaborador"],
    "journeys": ["Cadastrar uma meta e enviar para aprovação"]
  },
  "sourceRepositories": ["https://dev.azure.com/organizacao/projeto/_git/portal"],
  "clientProfile": "/clientes/perfil-do-cliente"
}
```

Os parâmetros obrigatórios `nativeDesignSystem` e `targets` também podem ser referências em linguagem natural, normalizadas na execução sem exigir que o usuário reescreva o design system. Sem design system, a avaliação usa [design-system.sem-design-system.json](../assets/design-system.sem-design-system.json) e registra a limitação.

## Adaptar o formato nativo

| Fonte | Extrair | Não inferir automaticamente |
|---|---|---|
| Repositório ou pacote disponível | Exports, tipos e props, *tokens*, código e documentação | Que todo export seja componente aprovado ou todo *wrapper* seja violação |
| Storybook | IDs de histórias, componentes, variantes, URLs executáveis | Que as histórias cubram todos os estados ou estejam corretas |
| DTCG ou JSON de *tokens* | Nomes, valores, tipos, aliases, temas, mapeamento CSS explícito | Nomes CSS derivados arbitrariamente dos nomes dos *tokens* |
| Documentação nativa | Políticas explícitas, restrições e exceções | Regras normativas a partir de exemplos isolados |
| Exportação Figma | IDs, instâncias, propriedades e variáveis presentes | Identidade correspondente no código sem mapeamento |
| Capturas de tela | Aparência e hipóteses localizadas | DOM, mensagens associadas a campos, foco ou origem de componente |

A extração feita por *parser* e a interpretação feita pelo Claude são registradas separadamente, e os aliases de *tokens* são resolvidos por tema quando há dados, com ciclos e referências ausentes sinalizados. Nenhum módulo do design system é executado para extrair metadados, porque a leitura se limita a arquivos de código, exportações e documentação.

## design-system.audit.json

O arquivo [design-system.example.json](../assets/design-system.example.json) mostra a forma. Os valores do exemplo são fictícios e nunca são usados como regra de cliente.

- `schemaVersion`: `"1.0"`.
- `name` e `sources`: cada fonte tem `id`, `location` e `revision` (`unknown` quando não determinada).
- `catalogComplete`: booleano, falso por padrão.
- `identityAttribute`: atributo `data-*` existente na aplicação. A ausência não é falha.
- `components`: `id`, `name` e `reference`, com `selector`, `imports`, `props` e `contracts` opcionais.
- `reference`: `{"source": "id-da-fonte", "pointer": "seção, ID ou arquivo:linha"}`. Todo contrato, regra de presença e política exige referência a uma fonte declarada.
- `imports`: `{"module": "@empresa/ui", "export": "Button"}`.
- `props`: mapa para `{"allowed": ["primary"], "reference": {...}, "changeTypes": ["Design-system"]}`. O *parser* verifica apenas valores literais.
- `sourceExemptions`: nomes JSX documentados como composição ou infraestrutura legítima.
- `nativeElements`: `{"selector": "button", "tag": "button", "replacement": "Button", "reference": {...}}`, com `replacement` cadastrado em `components`.
- `tokenPolicy`: `{"properties": ["color"], "allowedVariables": ["--color-text"], "allowedValues": ["inherit", "transparent"], "reference": {...}}`.

### Contratos de componente

Cada contrato tem `id`, `type` e `reference`, com `selector` relativo à raiz do componente, `title`, `impact`, `recommendation`, `changeTypes` e `severity` opcionais.

- `type: "attribute"`: `property` e `expected` (texto, `null` ou lista de valores aceitos). Com `match: "includesToken"`, o valor do atributo é dividido por espaços e o contrato é atendido quando qualquer valor esperado aparece entre as partes, o que serve para `class` e `aria-describedby`. O padrão é `match: "exact"`.
- `type: "style"`: `property` CSS e `expected` textual, inclusive `var(--token-real)`. O valor esperado é normalizado no navegador antes da comparação.
- `type: "count"`: `selector` relativo e `min` ou `max`.
- Contratos `attribute` e `style` verificam os elementos visíveis encontrados. Para exigir a existência de um filho, acrescentar um contrato `count` com `min: 1`.

### Tokens

Os *tokens* chegam ao contrato por três caminhos, e a origem define o peso deles na medição de consistência.

| Caminho | Forma | `origin` | `reviewed` |
| --- | --- | --- | --- |
| `tokens` | `{"name": "color.status.andamento", "value": "#005EB8", "type": "color", "cssVariable": "--status-andamento", "origin": "documentation", "reviewed": false}` | `documentation` por padrão, ou `code` | `false` por padrão |
| `tokenFiles` | `{"path": "tokens.json", "source": "fonte", "variables": {"color.text": "--color-text"}}`, com caminho relativo ao contrato, em DTCG (`$value`, `$type`) ou `value`/`type` | `code` | `true` |
| `tokenRoots` | Lista de pastas relativas ao contrato, com arquivos `.css` e `.scss` | `code` | `true` |

Em `tokenRoots`, a leitura captura variáveis CSS (`--nome`) declaradas no nível superior ou em regra de primeiro nível, como `:root`, e variáveis SCSS (`$nome`) no nível superior, com `pointer` no formato `arquivo:linha`. Arquivos que o PostCSS e a leitura linha a linha não conseguem interpretar entram nos avisos da coleta.

Divergência contra *token* de código, ou contra *token* de documentação marcado com `reviewed: true`, gera achado de consistência confirmado, e divergência contra *token* de documentação sem revisão gera achado para revisão. A marcação `reviewed: true` só é aplicada a um valor depois que o time de design o revisou e registrou a revisão no perfil do cliente.

### Regras de presença

`presenceRules` declara elementos que precisam existir em todo escopo de um tipo, como o controle de ordenação em toda tabela de listagem.

```json
{
  "id": "tabela-ordenavel",
  "role": "tabela de listagem",
  "scopeSelector": "table.lista",
  "requiredSelector": "th [aria-sort], th button.ordenar",
  "reference": {"source": "regras-time-design", "pointer": "Tabelas, ordenação"},
  "title": "Tabela de listagem sem ordenação",
  "impact": "A pessoa precisa percorrer todas as páginas para encontrar o registro mais recente.",
  "recommendation": "Aplicar o cabeçalho ordenável do design system à tabela.",
  "severity": "moderate",
  "changeTypes": ["HTML-structure", "JavaScript"]
}
```

- Obrigatórios: `id` único, `role` (rótulo usado no título padrão), `scopeSelector`, `requiredSelector` e `reference`.
- Opcionais: `title`, `impact`, `recommendation`, `severity` (padrão `moderate`) e `changeTypes` (padrão `HTML-structure`).
- Cada captura conta as ocorrências de `scopeSelector` sem `requiredSelector` dentro delas. Havendo pelo menos uma, a coleta gera um achado `consistency-presence:<id>` confirmado, com `heuristic: 4`. Escopo com mais de 1000 ocorrências não é avaliado, não gera achado e entra nos avisos da coleta com a mensagem "regra de presença <id> não avaliada".

## targets.json

O arquivo [targets.example.json](../assets/targets.example.json) mostra telas, perfis e uma jornada.

### Opções globais

- `viewports`: lista de `{width, height}`. Sem declaração, a coleta usa `{"width": 1366, "height": 768}`, a resolução contratual de referência.
- `locale` (padrão `pt-BR`), `colorScheme` (padrão `light`), `timeoutMs` (padrão 10000) e `maskSelectors`. O campo `wcagTags` das versões anteriores é ignorado com aviso.
- `maskSelectors`: lista de seletores CSS de áreas com dados pessoais. A captura cobre essas áreas com uma tarja, e o retrato do DOM grava `name` e `text` vazios para todo elemento dentro delas. Um seletor que não é CSS válido esvazia `name` e `text` de todos os elementos do retrato.
- `storageState`: sessão usada pelo perfil `anonimo`, fora da pasta da skill e da pasta de resultados.
- `loginURLPattern`: expressão regular da URL de login. Quando a URL final de uma tela ou jornada casa com ela e a URL esperada não casa, a linha de cobertura sai como `failed` com a mensagem "Sessão expirada ou login necessário para o perfil" seguida do id. A verificação acontece ao abrir a tela, ao esperar `readySelector`, depois de cada passo de estado ou de jornada e antes de cada captura. Na jornada, o índice do passo em que a sessão expirou fica em `failedStep` e, quando esse passo tem `capture`, a captura aparece como `failed` em `steps`.

### Perfis

```json
"profiles": [
  {"id": "gestor", "storageState": "/trabalho/sessoes/gestor.json",
   "login": {"url": "https://produto.exemplo/login", "successURL": "/metas"}},
  {"id": "colaborador", "storageState": "/trabalho/sessoes/colaborador.json",
   "login": {"url": "https://produto.exemplo/login", "successURL": "/metas",
     "steps": [
       {"action": "fill", "selector": "#usuario", "valueFromEnv": "AVALIACAO_COLABORADOR_USUARIO"},
       {"action": "fill", "selector": "#senha", "valueFromEnv": "AVALIACAO_COLABORADOR_SENHA"},
       {"action": "click", "selector": "button[type=submit]"}
     ]}}
]
```

- `id` único e diferente de `anonimo`, que é o perfil implícito de telas sem `profiles`.
- `storageState`: caminho relativo ao `targets.json` ou absoluto, sempre fora da pasta da skill e da pasta de resultados. A coleta recusa, antes de qualquer escrita, o `storageState` cujo caminho resolvido fica dentro de `--output`. O arquivo é gerado por `scripts/login.mjs`, descrito em [fluxo.md](fluxo.md).
- `login.url` e `login.successURL` (expressão regular aplicada à URL após o login) são obrigatórios quando `login` existe. `login.steps` é opcional e usa as mesmas ações dos cenários.
- Telas e jornadas escolhem perfis com `profiles: ["gestor"]`. Perfis não declarados são recusados.

### Telas

Cada tela tem `id` e `url` HTTP(S), com `expectedURL` (URL absoluta HTTP(S) esperada depois dos redirecionamentos, comparada por origem e caminho, nunca uma expressão regular), `readySelector`, `steps`, `states`, `include`, `exclude`, `kind: "design-system"`, `profiles`, `module` e `title` opcionais. `module` agrupa telas na barra lateral do relatório e no roteiro de teste com usuários, e `title` é o nome exibido.

Cada estado tem `id` único e `steps`, e a coleta cria um contexto novo para ele, carrega a URL, executa os passos da tela e depois os passos do estado, sem herdar nada dos outros estados.

### Jornadas

```json
"journeys": [
  {"id": "cadastrar-meta", "module": "Metas", "title": "Cadastrar meta", "url": "https://produto.exemplo/metas/nova",
   "profiles": ["colaborador"], "allowWrites": true,
   "steps": [
     {"action": "waitFor", "selector": "form#form-meta", "capture": "formulario-vazio"},
     {"action": "fill", "selector": "#titulo-meta", "value": "Meta de avaliação"},
     {"action": "click", "selector": "#salvar-meta", "writes": true, "capture": "confirmacao"}
   ]}
]
```

- Uma jornada roda em um único contexto de navegador por perfil e viewport, e o estado persiste entre os passos.
- Passos com `capture` geram captura, contratos, inventário de mensagens e retrato do DOM. O valor de `capture` é o `state` usado no parecer e precisa ser único na jornada.
- `id` da jornada não pode coincidir com o de uma tela, e `steps` não pode ser vazio.
- `allowWrites: true` autoriza passos que gravam dados no ambiente. Passo com `writes: true` em jornada sem `allowWrites: true` é recusado antes de abrir o navegador.
- `writes` é declarativo. O executor não detecta gravação, então um passo que grava sem declarar `writes: true` é executado normalmente. A marcação existe para que a revisão do `targets.json` identifique as ações com efeito no ambiente.
- Falha em ação que não é expectativa encerra a jornada como `failed`, com o número do passo. Falha em expectativa gera achado de comportamento e encerra a jornada como `partial-state`.

### Ações

- Interação: `click`, `fill`, `press`, `check`, `uncheck`, `selectOption`, `hover` e `waitFor`.
- Expectativa: `expectAttribute`, `expectFocused`, `expectVisible`, `expectHidden` e `expectCount`.
- Todas exigem `selector` na sintaxe do Playwright.
- `value` informa o valor, `valueFromEnv` lê o valor de uma variável de ambiente, `property` indica o atributo de `expectAttribute` e `state` o estado de `waitFor`.
- Nenhum JavaScript recebido no JSON é executado.

Expectativas aceitam `title`, `impact`, `recommendation`, `component`, `severity`, `reference` e `confirmed`. A falha de uma expectativa sai como `needs-review`, salvo com `confirmed: true`, porque a falha também pode vir de precondição do cenário.

## Parecer e localizações

O formato de `parecer.json` e `localizacoes.json`, a escala de severidade e as filas de esforço estão em [parecer.md](parecer.md). Os dois arquivos entram na finalização (`scripts/finalize.mjs`), nunca na coleta.

## Saídas

| Arquivo | Fase | Conteúdo |
| --- | --- | --- |
| `audit.json` | Coleta e finalização | Dados, procedência, cobertura, achados, grupos de consistência e, na finalização, parecer, localizações e filas |
| `report.html` | Coleta (preliminar) e finalização | Relatório autocontido de até 16 MB |
| `findings.csv` | Coleta e finalização | Um achado por linha, com `lane`, `heuristic` e `usability_severity` |
| `summary.md` | Coleta e finalização | Resumo com contagem por fila |
| `teste-com-usuarios.md` | Finalização | Hipóteses da fila "Hipóteses para testar" por módulo |
| `screens/` e `snapshots/` | Coleta, copiadas na finalização | Capturas de página inteira e retratos do DOM |

Os ids dos achados combinam regra, tela, estado, viewport, perfil, seletor, componente e localização. Comparações com `--baseline` exigem a mesma configuração, e achado ausente sai como `not-observed`, nunca como resolvido.
