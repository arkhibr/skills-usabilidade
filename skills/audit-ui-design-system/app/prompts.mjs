// Prompts das duas etapas que usam o Claude. O conteúdo normativo fica nos references/ da skill; aqui só se aponta para eles.
const v = (valor, vazio = 'não informado') => (valor && String(valor).trim() ? String(valor).trim() : vazio);

function contexto(pedido) {
  return [
    `Avaliação: ${v(pedido.nome)}${pedido.cliente ? ` (${pedido.cliente})` : ''}`,
    `Objetivo: ${v(pedido.objetivo)}`,
    `Alvo: ${pedido.alvo}. Endereço base: ${v(pedido.urlBase)}`,
    `Telas: ${v(pedido.telas)}`,
    `Jornadas: ${v(pedido.jornadas)}`,
    `Perfis de teste: ${pedido.perfis?.length ? pedido.perfis.join(', ') : 'nenhum declarado'}. Página de login: ${v(pedido.loginUrl, v(pedido.urlBase))}`,
    `Viewports: ${pedido.viewports?.length ? pedido.viewports.join(', ') : '1366x768'}`,
    `Design system: ${v(pedido.designSystem?.fonte, 'nenhum, usar design-system.sem-design-system.json')} (versão ${v(pedido.designSystem?.versao)}; regras semânticas escritas: ${v(pedido.designSystem?.regras)})`,
    `Perfil do cliente: ${v(pedido.perfilCliente, 'nenhum')}`,
    `Observações: ${v(pedido.observacoes, 'nenhuma')}`
  ].join('\n');
}

export function reconPrompt({pedido, runDir, skillDir, scratchCollection, previousError, mapa}) {
  const gravacao = pedido.gravacao === 'sim'
    ? 'Gravação autorizada: jornadas que gravam declaram allowWrites: true e cada passo que grava declara writes: true.'
    : 'Gravação não autorizada. Não declare allowWrites em nenhuma jornada e não inclua passos que enviem formulário.';
  return `Você executa a etapa de reconhecimento de uma avaliação heurística de usabilidade, seguindo a skill audit-ui-design-system.

Leia antes: ${skillDir}/SKILL.md, ${skillDir}/references/inputs.md, ${skillDir}/references/fluxo.md (seção 3 e 4) e ${skillDir}/references/mensagens.md (seção Provocar as mensagens na coleta).

${contexto(pedido)}

Já existe uma coleta de reconhecimento em ${scratchCollection}. Leia os retratos do DOM em ${scratchCollection}/snapshots/ e as capturas em ${scratchCollection}/screens/.

${mapa ? `O app explorou o site pela navegação e gravou o mapa em ${runDir}/mapa-navegacao.json (${mapa.telas} telas). A coleta de reconhecimento já cobre todas elas. Mantenha todas as telas do mapa no targets.json, com a mesma url, os mesmos estados (states) e, como id da tela, o campo idTela do mapa; você pode ajustar module e title. Para jornadas, use os caminhos de cliques do mapa (o campo passos de cada tela) e os seletores dos retratos, sem suposição.\n\n` : ''}${previousError ? `A validação recusou os arquivos anteriores com esta mensagem, literal:\n${previousError}\nCorrija os arquivos em ${runDir} e mantenha o que já estava certo.\n\n` : ''}Produza exatamente dois arquivos:
1. ${runDir}/targets.json: telas, estados, perfis, jornadas, module e title. Inclua estados que exibem as mensagens da tela, como envio com campo obrigatório vazio, filtro sem resultado e diálogo de exclusão capturado antes da resposta, dentro do que a regra de gravação permite. Seletores de prontidão, de passos e de captura copiados dos retratos, nunca supostos. Em cada tela, expectedURL é a URL absoluta HTTP(S) esperada depois dos redirecionamentos, nunca uma expressão regular. Sem pausas fixas e sem ações de negócio inventadas.
2. ${runDir}/design-system.audit.json: contrato derivado das fontes do design system, conforme inputs.md.

${gravacao}
${pedido.perfis?.length ? `Os perfis de teste (${pedido.perfis.join(', ')}) já estão autenticados: a pessoa entrou em cada um e o reconhecimento foi coletado logado. Declare em profiles apenas o id de cada perfil, sem login e sem passos de login; o app define a sessão. Em cada tela, liste em profiles os perfis que a enxergam. Defina loginURLPattern como expressão regular do caminho da página de login (${v(pedido.loginUrl, v(pedido.urlBase))}), para a coleta acusar sessão expirada.` : 'Não declare profiles: não há perfis de teste.'}
Não escreva credenciais em nenhum arquivo. Não escreva fora de ${runDir}. Ao terminar, responda em uma linha com o que foi gravado.`;
}

export function parecerPrompt({pedido, runDir, skillDir, collection, hasSource, previousError}) {
  const saidas = [`${runDir}/parecer.json`, `${runDir}/rubrica-mensagens.json`, ...(hasSource ? [`${runDir}/localizacoes.json`] : [])];
  const correcao = previousError
    ? `\nA finalização recusou o parecer anterior com esta mensagem, literal:\n${previousError}\nCorrija somente os itens recusados em ${runDir}/parecer.json e mantenha os demais como estão.\n`
    : '';
  return `Você escreve o parecer heurístico de uma avaliação de usabilidade, seguindo a skill audit-ui-design-system.

Leia antes: ${skillDir}/SKILL.md, ${skillDir}/references/parecer.md, ${skillDir}/references/evaluation.md, ${skillDir}/references/mensagens.md e ${skillDir}/references/heuristicas/README.md com o roteiro de cada heurística.

${contexto(pedido)}

A coleta está em ${collection}. Leia ${collection}/audit.json, as capturas em ${collection}/screens/ e os retratos do DOM em ${collection}/snapshots/. Para cada tela, estado e passo de jornada, aplique os roteiros das heurísticas e, para cada mensagem do inventário (messageList na cobertura), as diretrizes de mensagem.
${correcao}${hasSource ? `\nOs candidatos de localização no código estão em ${runDir}/candidatos.json. Abra cada candidato e confirme a linha antes de registrá-la.\n` : ''}
Produza os arquivos: ${saidas.join(', ')}. Sem mensagem de erro ou de aviso no inventário, grave [] em rubrica-mensagens.json.

Regras do parecer:
- Todo item segue a cadeia observado, interpretação, heurística, outras explicações, proposta, como validar e para aprender.
- Regra de evidência: todo item é hipótese salvo medido e confirmado. measured: true só cita achado confirmed da coleta.
- Cada item aponta tela, estado ou passo, perfil, viewport e região existentes na coleta. A região {selector} usa um seletor copiado do retrato do DOM da mesma captura.
- Item sobre mensagem informa messageKind e messageGuidelines com ids de mensagens.md.
- rubrica-mensagens.json pontua cada mensagem de erro e de aviso do inventário nas 12 diretrizes, com null quando não se aplica e comentário em toda nota igual ou menor que 2.
- Nenhum item afirma comportamento de usuário sem dado, e nenhuma URL, captura, medição ou norma é fabricada.
${hasSource ? '- localizacoes.json só inclui achados cuja linha você confirmou lendo o arquivo em ' + runDir + '/codigo/.\n' : ''}Não escreva fora de ${runDir}. Ao terminar, responda em uma linha com a quantidade de itens gravados.`;
}
