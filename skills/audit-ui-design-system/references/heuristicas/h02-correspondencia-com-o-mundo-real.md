# Heurística 2: correspondência entre o sistema e o mundo real

Nome original: *Match between system and the real world*. Roteiro de avaliação para quem escreve o parecer a partir das capturas, do retrato do DOM e do código.

## O que a heurística pede

O sistema fala a língua de quem o usa, com palavras, conceitos e ordem de informação conhecidos no trabalho dessa pessoa. Termos internos de banco de dados, siglas de equipe técnica e códigos de *workflow* ficam fora da interface.

A avaliação compara o vocabulário da tela com o vocabulário do processo de negócio que a tela atende, considerando o perfil que a usa.

## O que observar na tela

- Cabeçalhos de coluna, rótulos e mensagens com nomes de campo técnicos, siglas sem explicação ou abreviações de sistema.
- Ordem dos campos diferente da ordem em que a pessoa recebe ou preenche a informação no processo real.
- Unidades, datas e números fora do padrão brasileiro, como data em formato americano ou separador decimal com ponto.
- Ícones cujo significado depende de convenção interna da equipe.

## O que conferir no código

- Se o texto vem de arquivo de tradução ou de recursos, e se a chave foi exibida no lugar do valor.
- Se o rótulo é o nome da propriedade do modelo de dados, exibido sem tradução.
- Se a formatação de data e número usa o `locale` da aplicação.

## Evidência a registrar

- Texto exato exibido, copiado do retrato do DOM, com o seletor do elemento.
- Termo usado pelo negócio para o mesmo conceito, com a fonte: documentação do processo, conversa com Produto ou outra tela do mesmo sistema.
- Perfil da pessoa que vê o termo, porque perfis técnicos e operacionais diferem no vocabulário.

## Interpretações equivocadas comuns

- Classificar como jargão um termo que é vocabulário consolidado do domínio do cliente. Confirmar com Produto antes de propor troca.
- Propor sinônimo por preferência do avaliador, sem evidência de que o termo atual confunde quem usa.
- Misturar esta heurística com a 4: o mesmo conceito com nomes diferentes em telas diferentes é inconsistência, e o termo técnico em uma única tela é falta de correspondência.

## Exemplo de achado bem escrito

Achado sobre o painel de indicadores de um sistema de gestão de metas fictício.

```json
[
  {
    "title": "Coluna do painel exibe nome técnico do indicador",
    "heuristic": 2,
    "usabilitySeverity": "medio",
    "screen": "painel-indicadores",
    "state": "inicial",
    "profile": "gestor",
    "viewport": "1366x768",
    "region": {"selector": "#tabela-indicadores > thead > tr > th:nth-of-type(3)"},
    "observed": "O terceiro cabeçalho da tabela de indicadores exibe o texto KPI_ATG_PCT, e a coluna seguinte exibe o status Pendente WF para metas aguardando aprovação.",
    "interpretation": "A pessoa do perfil gestor pode não reconhecer que KPI_ATG_PCT é o percentual de atingimento da meta e pode não entender que Pendente WF significa aguardando aprovação do gestor.",
    "heuristicRationale": "A heurística 2 pede o vocabulário de quem usa. Os dois textos são identificadores internos de dados e de fluxo de aprovação.",
    "alternatives": [
      "O termo pode ser conhecido pelos gestores por aparecer também nos relatórios exportados do sistema.",
      "A chave de tradução pode estar ausente apenas no ambiente de homologação."
    ],
    "proposal": "Substituir os textos por Atingimento (%) e Aguardando aprovação, com os valores definidos pelo time de Produto no arquivo de traduções.",
    "validation": "Conferir no arquivo de traduções se a chave existe e, em teste com usuários do perfil gestor, pedir que expliquem o significado da coluna.",
    "expectedBehavior": "a pessoa do perfil gestor explica o significado da coluna e do status sem consultar outra fonte",
    "learning": "Correspondência com o mundo real significa usar as palavras do trabalho da pessoa. Nomes de campo e códigos de fluxo fazem sentido para a equipe técnica e exigem tradução para quem opera o sistema. Ver references/heuristicas/h02-correspondencia-com-o-mundo-real.md.",
    "changeTypes": ["Content"]
  }
]
```

## Para estudar

- Nielsen, J. (1994). *Enhancing the explanatory power of usability heuristics*. Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI '94), p. 152-158. https://doi.org/10.1145/191666.191729
- Nielsen Norman Group. *Match Between the System and the Real World (Usability Heuristic #2)*. https://www.nngroup.com/articles/match-system-real-world/
