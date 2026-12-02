# Heurística 1: visibilidade do status do sistema

Nome original: *Visibility of system status*. Roteiro de avaliação para quem escreve o parecer a partir das capturas, do retrato do DOM e do código.

## O que a heurística pede

O sistema informa à pessoa o que está acontecendo, com retorno adequado e em tempo razoável. Toda ação que muda dados, carrega conteúdo ou depende de processamento precisa de uma resposta perceptível na tela.

A pergunta que orienta a avaliação é se a pessoa, olhando apenas para a tela, consegue saber onde está, se a última ação foi aceita e se precisa esperar.

As mensagens de sucesso, as notificações, os estados vazios e os indicadores de carregamento desta heurística são avaliados também pelas diretrizes `N-2`, `N-4`, `N-5`, `V-1` e `V-4` de [mensagens.md](../mensagens.md), com o inventário de mensagens da coleta como evidência.

## O que observar na tela

- Resposta visível depois de salvar, enviar, excluir ou aprovar: mensagem, mudança de estado, redirecionamento com confirmação.
- Indicador de carregamento em listas, filtros e botões que disparam processamento demorado.
- Item de menu, aba ou trilha de navegação que indique a tela atual.
- Estado de itens em lista ou tabela (rascunho, em aprovação, concluído) apresentado com texto, além da cor.
- Em jornadas, a diferença entre a captura antes e depois da ação, passo a passo.

## O que conferir no código

- Se o tratador do clique exibe mensagem de sucesso e de falha, ou se só trata o caminho de sucesso.
- Se o botão fica desabilitado ou mostra progresso durante a requisição, para evitar envio duplicado.
- Se a mensagem de retorno usa região com `role="status"` ou `role="alert"`, para que leitores de tela a anunciem.
- Se existe componente de mensagem ou de carregamento no design system que a tela deixou de usar.

## Evidência a registrar

- Passo da jornada ou estado em que a resposta deveria aparecer, com a captura correspondente.
- Seletor do controle que dispara a ação, lido do retrato do DOM.
- Trecho do código que trata a resposta, quando a localização já foi feita.
- Perfil usado, porque permissões diferentes podem gerar respostas diferentes.

## Interpretações equivocadas comuns

- Considerar ausência de mensagem quando a captura foi feita antes do fim da requisição. Conferir o `waitFor` do passo antes de concluir.
- Tratar como falha de visibilidade um retorno que existe e aparece fora da área capturada. A captura cobre a página inteira, então a mensagem deve estar visível nela.
- Exigir mensagem para ações de leitura, como abrir um detalhe, quando a própria mudança de tela já informa o resultado.
- Atribuir à heurística 1 um problema de texto obscuro na mensagem, que pertence à heurística 2 ou à 9.

## Exemplo de achado bem escrito

Achado sobre o passo `confirmacao` da jornada de cadastro de meta, em um sistema de gestão de metas fictício.

```json
[
  {
    "title": "Cadastro de meta sem confirmação visível após salvar",
    "heuristic": 1,
    "usabilitySeverity": "alto",
    "screen": "cadastrar-meta",
    "state": "confirmacao",
    "profile": "colaborador",
    "viewport": "1366x768",
    "region": {"selector": "#salvar-meta"},
    "observed": "Na captura do passo confirmacao, depois do clique em Salvar meta, a tela mostra o mesmo formulário preenchido, sem mensagem, sem indicador de carregamento e com o botão #salvar-meta ainda habilitado.",
    "interpretation": "A pessoa do perfil colaborador pode não saber se a meta foi gravada e tende a clicar de novo ou a sair da tela para conferir na lista, o que pode gerar metas duplicadas.",
    "heuristicRationale": "A heurística 1 pede retorno perceptível para toda ação que altera dados. Salvar uma meta altera dados e a tela não apresenta resposta.",
    "alternatives": [
      "A mensagem pode aparecer depois de um tempo maior do que o aguardado pelo passo da jornada.",
      "O ambiente de homologação pode estar com o serviço de notificações desligado."
    ],
    "proposal": "Exibir a mensagem de sucesso do componente de alerta do design system em uma região role=status e desabilitar o botão durante o envio.",
    "validation": "Repetir a jornada com waitFor na região de mensagem e, em teste com usuários, observar se a pessoa clica em Salvar meta mais de uma vez.",
    "expectedBehavior": "a pessoa clica em Salvar meta uma única vez e segue para a lista sem voltar para conferir se a meta foi gravada",
    "learning": "Retorno de sistema é a confirmação de que a ação teve efeito. Sem ele, a pessoa repete a ação ou abandona a tarefa para verificar o resultado em outro lugar. Ver references/heuristicas/h01-visibilidade-do-status.md.",
    "changeTypes": ["JavaScript", "Content"]
  }
]
```

## Para estudar

- Nielsen, J. (1994). *Enhancing the explanatory power of usability heuristics*. Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI '94), p. 152-158. https://doi.org/10.1145/191666.191729
- Nielsen Norman Group. *Visibility of System Status*. https://www.nngroup.com/articles/visibility-system-status/
