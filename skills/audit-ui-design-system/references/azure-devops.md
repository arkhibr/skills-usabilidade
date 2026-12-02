# Código no Azure DevOps, somente leitura

A localização de achados no código usa clones locais dos repositórios Git do Azure DevOps, com acesso somente leitura, token em variável de ambiente e nenhum envio de volta ao servidor. Repositórios TFVC ficam fora do escopo desta skill.

## Token

- Criar um *personal access token* com escopo de organização e apenas o escopo *Code (read)* (`vso.code`), com validade curta.
- Guardar o valor na variável de ambiente `AZDO_TOKEN`, carregada de um cofre de segredos ou digitada na sessão, nunca em arquivo do pacote, do perfil do cliente ou da pasta de resultados.
- A Microsoft informa que tokens globais deixam de funcionar em 01/12/2026, por isso o token precisa ter escopo de uma organização.

## Pasta de trabalho

Os clones ficam em uma pasta de trabalho fora da pasta da skill e fora da pasta de resultados, por exemplo `~/avaliacao-trabalho/codigo/`. A pasta de resultados recebe apenas os arquivos gerados pela finalização.

## Clonar

O Azure DevOps aceita o token por autenticação HTTP Basic com usuário vazio, isto é, o valor em base64 da sequência `:` seguida do token. O cabeçalho é passado com `git -c` antes do subcomando, o que vale só para aquela execução e não grava o token em `.git/config`.

```bash
AZDO_AUTH=$(printf ':%s' "$AZDO_TOKEN" | base64 | tr -d '\n')
git -c http.extraHeader="Authorization: Basic $AZDO_AUTH" clone --depth 1 \
  https://dev.azure.com/<organizacao>/<projeto>/_git/<repositorio> \
  ~/avaliacao-trabalho/codigo/<repositorio>
unset AZDO_AUTH
```

O `tr -d '\n'` remove a quebra de linha que algumas versões de `base64` inserem em valores longos. Para outra branch, acrescentar `--branch <nome>` ao `clone`.

## Conferir que o token não ficou gravado

```bash
git -C ~/avaliacao-trabalho/codigo/<repositorio> config --list --show-origin | grep -i authorization
```

O comando não deve listar nenhuma linha. A URL do `remote` também não contém usuário nem token, porque o clone usa a URL sem credencial.

## Atualizar

Para obter a versão mais recente, apagar a pasta do clone e clonar de novo com o mesmo comando. O clone raso (`--depth 1`) é rápido e evita manter histórico que a busca não usa.

## Regras

- Nenhum `push`, `commit` ou alteração nos arquivos clonados. A busca de `scripts/locate.mjs` só lê.
- A pasta de trabalho é apagada ao final da avaliação, salvo pedido contrário de quem contratou a avaliação.
- O relatório cita arquivo e linha relativos ao repositório e nunca copia trechos extensos do código do cliente.

## Fontes

- Microsoft Learn. *Use personal access tokens*. https://learn.microsoft.com/en-us/azure/devops/organizations/accounts/use-personal-access-tokens-to-authenticate
- Microsoft Learn. *Authorize access to REST APIs with OAuth 2.0*, tabela de escopos. https://learn.microsoft.com/en-us/azure/devops/integrate/get-started/authentication/oauth
