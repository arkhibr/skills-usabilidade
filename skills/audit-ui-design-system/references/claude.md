# Utilizar no Claude e no Claude Code

## Instalar

O ZIP contém uma única pasta `audit-ui-design-system` com `SKILL.md`, scripts, contratos de exemplo, referências, licenças e dependências fixadas. O pacote não inclui `node_modules`, o navegador nem documentos de clientes, e não depende de ChatGPT, OpenAI API ou metadados de outro hospedeiro.

### Claude Code

Extrair a pasta `audit-ui-design-system` do ZIP para uma das localizações:

- Pessoal: `~/.claude/skills/audit-ui-design-system/`
- Projeto: `.claude/skills/audit-ui-design-system/`

Os recursos são resolvidos pela pasta que contém o `SKILL.md`, disponível no conteúdo da skill como `${CLAUDE_SKILL_DIR}`, e nunca pelo diretório de trabalho do projeto.

### Claude

1. Habilitar a execução de código na conta ou organização, quando disponível.
2. Abrir *Customize* e depois *Skills*, adicionar uma skill e escolher *Upload a skill*.
3. Enviar o ZIP sem remover a pasta raiz e habilitar a skill.

O envio da skill não garante Node.js 24, Chromium, acesso de rede nem acesso a sites autenticados. Antes de executar, o Claude verifica esses recursos e registra o que estiver bloqueado. A coleta com perfis autenticados, o clone do Azure DevOps e a abertura de navegador visível para login exigem o Claude Code em máquina local. No Claude web, sem esses recursos, a skill se limita a revisar um `audit.json` já produzido ou a fazer revisão documental, com as limitações declaradas.

## Preparar a execução

Na pasta da skill, ou em uma cópia gravável sem `node_modules` quando a pasta instalada for somente leitura:

```bash
node --version
npm ci --omit=dev --ignore-scripts --no-fund --no-audit
node node_modules/playwright/cli.js install chromium
```

O Node.js precisa estar na versão 24 ou superior. Com Chromium local compatível, `AUDIT_BROWSER_EXECUTABLE` aponta para ele e dispensa a instalação, e `AUDIT_BROWSER_ARGS` recebe apenas argumentos explícitos, em lista JSON, exigidos pelo ambiente.

## Exemplo de pedido no Claude Code

```text
/audit-ui-design-system
Avaliação heurística e de consistência do módulo de metas na homologação.
Design system: /repositorios/design-system (tokens em src/tokens) e https://ds.exemplo/documentacao
Telas: https://homologacao.exemplo/metas e https://homologacao.exemplo/metas/nova
Jornada: cadastrar uma meta e salvar, gravação autorizada em homologação
Perfis: gestor e colaborador, sessões em ~/sessoes-avaliacao/
Código: https://dev.azure.com/organizacao/projeto/_git/portal, token em AZDO_TOKEN
Perfil do cliente: /clientes/perfil-do-cliente
Resultados em ~/avaliacoes/2026-10-metas/
```

O Claude segue o fluxo de [fluxo.md](fluxo.md): prepara as sessões, reconhece as telas, escreve o `targets.json` e o contrato, coleta, clona e localiza no código, escreve o parecer, finaliza, verifica o relatório e entrega o resumo.

## Publicar o relatório

No Claude Code com conta claude.ai, o `report.html` final pode ser publicado como Artifact, que nasce privado e respeita o limite de 16 MB por página. O Claude oferece a publicação ao final e publica somente com o aceite de quem pediu a avaliação, depois de confirmar que as capturas não mostram dados pessoais sem máscara. Sem Artifact disponível, o relatório é entregue pelo caminho local.

## Limites

Os scripts não chamam a API da Anthropic nem outro modelo. A interpretação das fontes, o parecer heurístico e a confirmação das localizações no código são feitos pelo Claude hospedeiro. Os testes automatizados validam o código Node e não comprovam a importação nem a execução na conta Claude do usuário.

O empacotador `scripts/package.py` usa a biblioteca padrão do Python 3, gera apenas o pacote para o Claude e não é necessário para executar a avaliação.

Fontes verificadas em 25/10/2026:

- https://support.claude.com/en/articles/12512198-how-to-create-custom-skills
- https://support.claude.com/en/articles/12512180-use-skills-in-claude
- https://code.claude.com/docs/en/skills
