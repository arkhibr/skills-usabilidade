# Heurística 9: ajudar a reconhecer, diagnosticar e recuperar erros

Nome original: *Help users recognize, diagnose, and recover from errors*. Roteiro de avaliação para quem escreve o parecer a partir das capturas, do retrato do DOM e do código.

## O que a heurística pede

Mensagens de erro usam linguagem simples, indicam o problema com precisão e sugerem uma solução. A mensagem aparece perto do ponto onde a pessoa precisa agir e preserva o que ela já preencheu.

A avaliação usa os estados de erro declarados no `targets.json`, como envio de formulário incompleto, e as falhas de expectativa registradas na coleta.

As mensagens de erro desta heurística são avaliadas também pelas 12 diretrizes de mensagem de erro e pelas diretrizes de formulário de [mensagens.md](../mensagens.md). Cada mensagem de erro do inventário recebe nota na rubrica de mensagens de erro, e o item do parecer cita as diretrizes em `messageGuidelines`.

## O que observar na tela

- Mensagens com códigos de erro, texto técnico ou frases genéricas como "ocorreu um erro".
- Mensagem exibida longe do campo com problema, sem marcar o campo.
- Formulário que perde os dados digitados depois do erro.
- Mensagem que informa o problema e não diz o que fazer para resolver.

## O que conferir no código

- Se a mensagem vem do servidor sem tradução para o texto da interface.
- Se o campo com erro recebe `aria-invalid="true"` e `aria-describedby` apontando para a mensagem.
- Se o foco é levado ao primeiro campo com erro ou ao resumo de erros depois do envio.

## Evidência a registrar

- Captura do estado de erro com o texto exato da mensagem e o seletor dela.
- Campos afetados, com os atributos lidos do retrato do DOM.
- Passo da jornada ou estado que provocou o erro, para que o achado possa ser reproduzido.

## Interpretações equivocadas comuns

- Avaliar apenas o texto. A posição da mensagem, a marcação do campo e a preservação dos dados fazem parte da heurística.
- Atribuir a esta heurística a ausência de validação antes do envio, que pertence à heurística 5.
- Registrar como defeito da interface uma mensagem causada por dado de homologação inconsistente sem citar essa explicação em `alternatives`.

## Exemplo de achado bem escrito

Achado sobre o estado de erro do formulário de meta de um sistema de gestão de metas fictício.

```json
[
  {
    "title": "Erro de validação da meta com código técnico e sem indicar o campo",
    "heuristic": 9,
    "usabilitySeverity": "alto",
    "screen": "meta-edicao",
    "state": "erro-validacao",
    "profile": "colaborador",
    "viewport": "1366x768",
    "region": {"x": 240, "y": 172, "width": 880, "height": 56},
    "observed": "Depois do envio com o campo Peso da meta vazio, o topo do formulário exibe Erro 422: falha na validação. Nenhum campo recebe destaque e o retrato do DOM não registra aria-invalid em nenhum campo.",
    "interpretation": "A pessoa do perfil colaborador não sabe qual campo corrigir e pode revisar o formulário inteiro ou desistir do cadastro, principalmente em formulários com muitos campos.",
    "heuristicRationale": "A heurística 9 pede mensagem em linguagem simples, que indique o problema e a solução. A mensagem traz um código HTTP e não identifica o campo.",
    "alternatives": [
      "A mensagem detalhada por campo pode existir e falhar só em homologação por diferença de versão da API.",
      "O componente de formulário pode marcar os campos apenas depois de a pessoa sair de cada um."
    ],
    "proposal": "Exibir a mensagem junto ao campo Peso da meta com o texto Informe o peso da meta em percentual, marcar o campo com aria-invalid e levar o foco a ele.",
    "validation": "Conferir no código se a resposta da API traz o nome do campo e, em teste com usuários, observar quanto tempo a pessoa leva para corrigir o formulário após o erro.",
    "expectedBehavior": "a pessoa identifica o campo Peso da meta como causa do erro e corrige o formulário sem revisar os demais campos",
    "learning": "Uma boa mensagem de erro diz o que aconteceu, onde aconteceu e como resolver, perto do lugar em que a pessoa vai agir. Código técnico ajuda o suporte e precisa de tradução para quem usa o sistema. Ver references/heuristicas/h09-recuperacao-de-erros.md.",
    "changeTypes": ["Content", "HTML-attributes", "JavaScript"]
  }
]
```

## Para estudar

- Nielsen, J. (1994). *Enhancing the explanatory power of usability heuristics*. Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI '94), p. 152-158. https://doi.org/10.1145/191666.191729
- Nielsen Norman Group. *Error-Message Guidelines*. https://www.nngroup.com/articles/error-message-guidelines/
