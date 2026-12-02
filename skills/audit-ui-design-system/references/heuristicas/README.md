# Roteiros das 10 heurísticas de Nielsen

Esta pasta reúne um roteiro por heurística de usabilidade de Jakob Nielsen. Os roteiros orientam o Claude que escreve o parecer heurístico e servem de material de estudo para quem revisa o relatório.

## Como usar os roteiros

Para cada tela, estado e passo de jornada da coleta, ler a captura (`screens/`), o retrato do DOM (`snapshots/`), os achados determinísticos do `audit.json` e os roteiros das heurísticas que se aplicam. O parecer só registra o que está visível na captura, no retrato ou no código lido, e cada item segue a cadeia de orientação descrita em [parecer.md](../parecer.md).

Cada roteiro tem sete seções na mesma ordem:

1. O que a heurística pede.
2. O que observar na tela.
3. O que conferir no código.
4. Evidência a registrar.
5. Interpretações equivocadas comuns.
6. Exemplo de achado bem escrito, em JSON aceito pela validação do parecer.
7. Para estudar, com a fonte original e o artigo do Nielsen Norman Group.

Os exemplos usam um sistema de gestão de metas fictício, com as telas `metas-lista`, `meta-edicao`, `painel-indicadores` e a jornada `cadastrar-meta`. Os nomes de tela, perfil e seletor servem só para ilustrar o formato e precisam ser trocados pelos da coleta real.

## Índice

| Nº | Roteiro | Nome original |
| --- | --- | --- |
| 1 | [Visibilidade do status do sistema](h01-visibilidade-do-status.md) | *Visibility of system status* |
| 2 | [Correspondência entre o sistema e o mundo real](h02-correspondencia-com-o-mundo-real.md) | *Match between system and the real world* |
| 3 | [Controle e liberdade do usuário](h03-controle-e-liberdade.md) | *User control and freedom* |
| 4 | [Consistência e padrões](h04-consistencia-e-padroes.md) | *Consistency and standards* |
| 5 | [Prevenção de erros](h05-prevencao-de-erros.md) | *Error prevention* |
| 6 | [Reconhecimento sem memorização](h06-reconhecimento-sem-memorizacao.md) | *Recognition rather than recall* |
| 7 | [Flexibilidade e eficiência de uso](h07-flexibilidade-e-eficiencia.md) | *Flexibility and efficiency of use* |
| 8 | [Estética e design minimalista](h08-estetica-e-minimalismo.md) | *Aesthetic and minimalist design* |
| 9 | [Reconhecer, diagnosticar e recuperar erros](h09-recuperacao-de-erros.md) | *Help users recognize, diagnose, and recover from errors* |
| 10 | [Ajuda e documentação](h10-ajuda-e-documentacao.md) | *Help and documentation* |

A heurística 4 se apoia na medição automática de consistência. O roteiro dela explica como os achados `consistency-variant` e `consistency-presence` da coleta entram no parecer com `measured: true`. As heurísticas 1, 5, 9 e 10 se apoiam no inventário e nas verificações de mensagens, descritos em [mensagens.md](../mensagens.md).

## Regras comuns a todas as heurísticas

- Todo item do parecer é uma previsão do avaliador. Sem medição que o confirme, ele entra como hipótese e vai para a fila "Hipóteses para testar".
- A severidade do parecer usa a escala `critico`, `alto`, `medio` e `baixo` no campo `usabilitySeverity`, com os critérios de [parecer.md](../parecer.md). A severidade das verificações automáticas continua no campo `severity` dos achados de consistência, design system e mensagem.
- Um mesmo problema costuma tocar mais de uma heurística. O item escolhe a heurística que explica melhor a dificuldade e cita as outras no campo `heuristicRationale`, quando for útil.
- Sem acesso à tela ou ao código, a evidência fica limitada ao que foi coletado. Nada é inferido a partir de telas que a coleta não percorreu.

## Fontes gerais

- Nielsen, J. (1994). *Enhancing the explanatory power of usability heuristics*. Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI '94), p. 152-158. https://doi.org/10.1145/191666.191729
- Nielsen Norman Group. *10 Usability Heuristics for User Interface Design*. https://www.nngroup.com/articles/ten-usability-heuristics/
- Nielsen Norman Group. *How to Conduct a Heuristic Evaluation*. https://www.nngroup.com/articles/how-to-conduct-a-heuristic-evaluation/
