'use strict';
const ETAPAS = [['ambiente', 'Ambiente'], ['login', 'Login dos perfis'], ['exploracao', 'Exploração do site'], ['reconhecimento', 'Reconhecimento das telas'], ['coleta', 'Coleta nas telas'],
  ['localizacao', 'Busca no código'], ['parecer', 'Parecer heurístico'], ['finalizacao', 'Finalização'], ['portal', 'Portal da pasta']];
const ROTULO_ESTADO = {iniciada: 'em andamento', concluida: 'concluída', falhou: 'falhou'};
const STATUS = {criada: 'Criada', 'em-execucao': 'Em execução', concluida: 'Concluída', bloqueada: 'Bloqueada', cancelada: 'Cancelada'};
const $ = id => document.getElementById(id);
let fonte = null; let execucaoAtual = null;

const api = async (url, opcoes = {}) => {
  const r = await fetch(url, {...opcoes, headers: {'content-type': 'application/json'}, body: opcoes.body === undefined ? undefined : JSON.stringify(opcoes.body)});
  const corpo = await r.json().catch(() => ({}));
  return {ok: r.ok, status: r.status, corpo};
};
const data = iso => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'}); };
const marcados = nome => [...document.querySelectorAll(`input[name=${nome}]:checked`)].map(i => i.value);
const radio = nome => document.querySelector(`input[name=${nome}]:checked`)?.value;
const lista = texto => texto.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);

function lerFormulario() {
  return {
    nome: $('nome').value, cliente: $('cliente').value, objetivo: $('objetivo').value, alvo: radio('alvo'), urlBase: $('urlBase').value,
    telas: $('telas').value, jornadas: $('jornadas').value, gravacao: radio('gravacao'), loginUrl: $('loginUrl').value, perfis: lista($('perfis').value), explorar: $('explorar').checked, profundidade: $('profundidade').value, maxTelas: $('maxTelas').value,
    designSystem: {fonte: $('dsFonte').value, versao: $('dsVersao').value, regras: $('dsRegras').value},
    codigo: {tecnologias: marcados('tec'), repositorio: $('repositorio').value}, viewports: marcados('vp'), perfilCliente: $('perfilCliente').value, observacoes: $('observacoes').value
  };
}
function preencher(p) {
  $('nome').value = p.nome ?? ''; $('cliente').value = p.cliente ?? ''; $('objetivo').value = p.objetivo ?? ''; $('urlBase').value = p.urlBase ?? '';
  $('telas').value = p.telas ?? ''; $('jornadas').value = p.jornadas ?? ''; $('perfis').value = (p.perfis ?? []).join(', '); $('loginUrl').value = p.loginUrl ?? ''; $('explorar').checked = !!p.explorar; $('profundidade').value = p.profundidade ?? 3; $('maxTelas').value = p.maxTelas ?? 25; alternarExploracao();
  $('dsFonte').value = p.designSystem?.fonte ?? ''; $('dsVersao').value = p.designSystem?.versao ?? ''; $('dsRegras').value = p.designSystem?.regras || 'nao';
  $('repositorio').value = p.codigo?.repositorio ?? ''; $('perfilCliente').value = p.perfilCliente ?? ''; $('observacoes').value = p.observacoes ?? '';
  for (const nome of ['alvo', 'gravacao']) { const alvo = document.querySelector(`input[name=${nome}][value="${p[nome]}"]`); if (alvo) alvo.checked = true; }
  for (const i of document.querySelectorAll('input[name=tec]')) i.checked = (p.codigo?.tecnologias ?? []).includes(i.value);
  for (const i of document.querySelectorAll('input[name=vp]')) i.checked = (p.viewports ?? []).includes(i.value);
}

function alternarExploracao() { const on = $('explorar').checked; $('profundidade').disabled = !on; $('maxTelas').disabled = !on; }
$('explorar').addEventListener('change', alternarExploracao);

function desenharEtapas() {
  const ol = $('etapas'); ol.replaceChildren();
  for (const [id, rotulo] of ETAPAS) {
    const li = document.createElement('li'); li.dataset.etapa = id;
    const nome = document.createElement('span'); nome.textContent = rotulo;
    const estado = document.createElement('span'); estado.className = 'estado';
    li.append(nome, estado); ol.append(li);
  }
}
function marcarEtapa(id, status) {
  const li = document.querySelector(`#etapas li[data-etapa="${id}"]`); if (!li) return;
  li.dataset.estado = status; li.querySelector('.estado').textContent = ROTULO_ESTADO[status] ?? '';
}
function log(linha) {
  const el = $('log'); const colado = el.scrollTop + el.clientHeight >= el.scrollHeight - 8;
  el.append(linha + '\n'); if (colado) el.scrollTop = el.scrollHeight;
}
function situacao(texto) { $('situacao').textContent = texto; }
function emExecucao(sim) { $('executar').disabled = sim; $('cancelar').hidden = !sim; if (!sim) $('aviso-login').hidden = true; }

function mostrarAvisoLogin(perfil, url) {
  const aviso = $('aviso-login'); const texto = document.createElement('span');
  texto.textContent = `Aguardando o login do perfil ${perfil}. Entre normalmente na janela do navegador que abriu em ${url}. Quando terminar, volte aqui e clique no botão. `;
  const botao = document.createElement('button'); botao.type = 'button'; botao.className = 'secundario'; botao.textContent = 'Concluí o login';
  botao.addEventListener('click', async () => { botao.disabled = true; const r = await api(`/api/execucoes/${execucaoAtual}/login-concluido`, {method: 'POST', body: {perfil}}); if (r.ok) aviso.hidden = true; else botao.disabled = false; });
  aviso.replaceChildren(texto, botao); aviso.hidden = false;
}
function acompanhar(id) {
  fonte?.close(); execucaoAtual = id; desenharEtapas(); $('log').textContent = ''; $('resultado').hidden = true; emExecucao(true); situacao('Execução em andamento.');
  fonte = new EventSource(`/api/execucoes/${id}/eventos`);
  fonte.onmessage = async msg => {
    const e = JSON.parse(msg.data);
    if (e.tipo === 'etapa') { marcarEtapa(e.etapa, e.status); if (e.status === 'iniciada' && e.etapa !== 'login') $('aviso-login').hidden = true; }
    else if (e.tipo === 'log') log(e.linha);
    else if (e.tipo === 'aguardando-login') mostrarAvisoLogin(e.perfil, e.url);
    else if (e.tipo === 'fim') { fonte.close(); fonte = null; await terminar(id, e.status); }
  };
  fonte.onerror = () => { if (fonte && fonte.readyState === EventSource.CLOSED) { fonte = null; emExecucao(false); } };
}
async function terminar(id, status) {
  emExecucao(false); execucaoAtual = null;
  const {corpo: execucoes} = await api('/api/execucoes'); const run = execucoes.find(r => r.id === id);
  situacao(`Execução ${(STATUS[status] ?? status).toLowerCase()}.`);
  if (status === 'concluida' && run?.relatorio) { $('caminho').value = run.relatorio; $('resultado').hidden = false; }
  if (status === 'bloqueada' && run?.bloqueios?.length) for (const b of run.bloqueios) log('BLOQUEIO: ' + b);
  await carregarHistorico();
}

async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); } catch { const t = document.createElement('textarea'); t.value = texto; document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); }
}
async function carregarHistorico() {
  const {corpo: runs} = await api('/api/execucoes'); const ul = $('historico'); ul.replaceChildren();
  $('sem-historico').hidden = runs.length > 0;
  for (const r of runs) {
    const li = document.createElement('li');
    const nome = document.createElement('div'); nome.className = 'nome'; nome.textContent = r.nome;
    const st = document.createElement('span'); st.className = `st st-${r.status}`; st.textContent = STATUS[r.status] ?? r.status; nome.append(st);
    const meta = document.createElement('div'); meta.className = 'meta'; meta.textContent = `${r.cliente ? r.cliente + ' · ' : ''}${data(r.criadoEm)}`;
    li.append(nome, meta);
    if (r.bloqueios?.length) { const b = document.createElement('ul'); b.className = 'bloq'; for (const m of r.bloqueios) { const x = document.createElement('li'); x.textContent = m; b.append(x); } li.append(b); }
    const reusar = document.createElement('button'); reusar.type = 'button'; reusar.className = 'secundario'; reusar.textContent = 'Usar estes parâmetros';
    reusar.addEventListener('click', async () => { const {corpo} = await api(`/api/execucoes/${r.id}`); preencher(corpo.pedido); window.scrollTo({top: 0}); $('nome').focus(); });
    li.append(reusar);
    if (r.relatorio) { const c = document.createElement('button'); c.type = 'button'; c.className = 'secundario'; c.textContent = 'Copiar caminho do relatório'; c.addEventListener('click', () => copiar(r.relatorio)); li.append(c); }
    ul.append(li);
  }
  return runs;
}

$('form').addEventListener('submit', async ev => {
  ev.preventDefault(); const erros = $('erros'); erros.hidden = true;
  const criada = await api('/api/execucoes', {method: 'POST', body: lerFormulario()});
  if (!criada.ok) { erros.textContent = (criada.corpo.errors ?? [criada.corpo.error ?? 'Não foi possível criar a avaliação.']).join('. ') + '.'; erros.hidden = false; return; }
  const id = criada.corpo.id; const inicio = await api(`/api/execucoes/${id}/executar`, {method: 'POST'});
  if (!inicio.ok) { erros.textContent = inicio.corpo.error ?? 'Não foi possível iniciar a execução.'; erros.hidden = false; await carregarHistorico(); return; }
  acompanhar(id); await carregarHistorico();
});
$('cancelar').addEventListener('click', async () => { if (execucaoAtual) { $('cancelar').disabled = true; await api(`/api/execucoes/${execucaoAtual}/cancelar`, {method: 'POST'}); $('cancelar').disabled = false; situacao('Cancelando…'); } });
$('copiar').addEventListener('click', () => copiar($('caminho').value));

// Abas: Avaliação (formulário e andamento) e Metodologia. A execução em curso continua em segundo plano ao trocar de aba.
(function abas() {
  const tabs = [...document.querySelectorAll('[role=tab]')]; const paineis = [...document.querySelectorAll('[role=tabpanel]')];
  const ativar = id => { for (const a of tabs) { const on = a.getAttribute('aria-controls') === id; a.setAttribute('aria-selected', String(on)); a.tabIndex = on ? 0 : -1; } for (const p of paineis) p.hidden = p.id !== id; };
  const doHash = () => { const h = location.hash.slice(1); if (h === 'avaliacao' || h === 'metodologia') ativar(h); else if (h.startsWith('d-')) { ativar('metodologia'); document.getElementById(h)?.scrollIntoView(); } };
  tabs.forEach((a, i) => {
    a.addEventListener('click', () => { const id = a.getAttribute('aria-controls'); ativar(id); history.replaceState(null, '', '#' + id); });
    a.addEventListener('keydown', e => { const d = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (!d) return; const n = tabs[(i + d + tabs.length) % tabs.length]; n.focus(); n.click(); e.preventDefault(); });
  });
  window.addEventListener('hashchange', doHash); ativar('avaliacao'); doHash();
})();

(async () => {
  desenharEtapas();
  const {corpo: config} = await api('/api/config'); $('pasta-saida').textContent = config.outRoot;
  const runs = await carregarHistorico(); const andando = runs.find(r => r.status === 'em-execucao');
  if (andando) acompanhar(andando.id);
})();
