# Perfil do cliente

A skill é genérica e não carrega documentos de clientes. O material específico de um cliente fica em uma pasta de perfil mantida fora do pacote, passada à finalização por `--client-profile` e lida pelo Claude durante a preparação dos cenários e do parecer.

## Estrutura da pasta

```text
perfil-do-cliente/
  perfil.json            obrigatório, lido por finalize.mjs
  regras-semanticas.md   opcional, lido pelo Claude
  exemplos.md            opcional, lido pelo Claude
```

O exemplo de forma está em [client-profile.example/perfil.json](../assets/client-profile.example/perfil.json). Os valores do exemplo são fictícios e precisam ser substituídos pelos do cliente.

## Campos de perfil.json

| Campo | Quem usa | Efeito |
| --- | --- | --- |
| `nome` | `finalize.mjs` | Nome exibido no cabeçalho do relatório e gravado em `audit.json`. |
| `userTestTemplate` | `finalize.mjs` | Cabeçalho de cada módulo em `teste-com-usuarios.md`. O marcador `{modulo}` é substituído pelo nome do módulo. |
| `viewports` | Claude | Copiado para `viewports` do `targets.json`, porque a coleta não lê o perfil. |
| `locale` | Claude | Copiado para `locale` do `targets.json`. |
| `regrasSemanticas` e `exemplos` | Claude | Nomes dos arquivos complementares dentro da pasta do perfil. |

A finalização grava o conteúdo de `perfil.json` em `audit.json` e o nome da pasta, sem o caminho, em `finalization.clientProfile`. Nenhum outro campo de `perfil.json` altera o comportamento dos scripts. O `report.html` embute apenas o `nome` do perfil, e caminhos absolutos citados em avisos, fontes e erros aparecem no relatório só com o nome do arquivo, como `b.css`.

## Regras semânticas

O arquivo de regras semânticas registra decisões do time de design que o design system ainda não documenta, como o significado de cada cor de etiqueta ou a obrigatoriedade de ordenação em tabelas de listagem. Cada regra informa componente, significado, valor, fonte, quem revisou e data.

O Claude transforma regras revisadas em entradas do contrato do design system:

- Valores de cor e espaçamento viram `tokens` com `origin: "documentation"` e `reviewed: true`, o que permite à medição de consistência confirmar divergências contra eles.
- Obrigatoriedades viram `presenceRules`, conforme [inputs.md](inputs.md).
- Regras sem revisão continuam com `reviewed: false` e geram apenas achados para revisão.

A skill nunca preenche valor de regra semântica por conta própria. Regra pendente de definição fica registrada como pendente no arquivo do perfil.

## Exemplos do cliente

O arquivo de exemplos guarda achados de referência nos módulos do cliente, usados para calibrar o parecer nas primeiras telas. Exemplos são descritos como problemas a verificar e só viram achados depois de observados na coleta.

## Cuidados

- A pasta do perfil fica fora da pasta da skill e fora da pasta de resultados.
- Nenhum arquivo do perfil contém senha, token ou `storageState`.
- Ao gerar o pacote da skill, nenhum arquivo do perfil é copiado para dentro dele.
