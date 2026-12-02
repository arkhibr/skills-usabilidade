import path from 'node:path';
// Schema do pedido de avaliação: os campos do formulário de parametrização.
const ALVOS = ['homologacao', 'site-publico', 'somente-codigo'];
const GRAVACOES = ['sim', 'nao'];
const LOGINS = ['formulario', 'sso-mfa', 'sem-login', 'nao-sei'];
const SEGREDO = /^(senha|password|passwd|token|secret)$/i;

function temSegredo(value, caminho = '') {
  if (!value || typeof value !== 'object') return null;
  for (const [key, inner] of Object.entries(value)) {
    if (SEGREDO.test(key)) return caminho + key;
    const achado = temSegredo(inner, `${caminho}${key}.`);
    if (achado) return achado;
  }
  return null;
}
// Repositório: URL do Azure DevOps (o token só vai para esse host) ou caminho local absoluto. Nunca algo que o git leia como opção.
export const repositorioValido = repo => repo === '' || /^https:\/\/dev\.azure\.com\/\S+$/.test(repo) || (/^(\/|[A-Za-z]:[\\/]|\\\\)/.test(repo) && !/\s--|[\0\n]/.test(repo));
const texto = value => (typeof value === 'string' ? value.trim() : '');
const lista = value => (Array.isArray(value) ? value.map(texto).filter(Boolean) : []);

export function validatePedido(input) {
  const errors = [];
  const raw = input && typeof input === 'object' ? input : {};
  const segredo = temSegredo(raw);
  if (segredo) errors.push(`campo ${segredo}: segredos não entram no pedido, use variável de ambiente`);
  const alvo = raw.alvo ?? 'homologacao';
  if (!ALVOS.includes(alvo)) errors.push(`alvo inválido: ${alvo}`);
  const gravacao = raw.gravacao ?? 'nao';
  if (!GRAVACOES.includes(gravacao)) errors.push(`gravacao inválida: ${gravacao}`);
  const login = raw.login ?? 'nao-sei';
  if (!LOGINS.includes(login)) errors.push(`login inválido: ${login}`);
  if (!texto(raw.nome)) errors.push('nome é obrigatório');
  if (alvo !== 'somente-codigo' && !texto(raw.urlBase)) errors.push('urlBase é obrigatório quando há aplicação para avaliar');
  const viewports = lista(raw.viewports);
  if (viewports.some(v => !/^\d{3,5}x\d{3,5}$/.test(v))) errors.push('viewports deve usar o formato LarguraxAltura, como 1366x768');
  const loginUrl = texto(raw.loginUrl);
  if (loginUrl) { try { if (!/^https?:$/.test(new URL(loginUrl).protocol)) throw new Error(); } catch { errors.push('loginUrl deve ser uma URL http ou https'); } }
  const perfis = lista(raw.perfis);
  if (perfis.some(id => !/^[A-Za-z0-9_-]{1,40}$/.test(id))) errors.push('perfis deve usar só letras, números, hífen e sublinhado, com até 40 caracteres');
  const inteiro = (valor, padrao) => (valor === undefined || valor === '' || valor === null ? padrao : Number(valor));
  const profundidade = inteiro(raw.profundidade, 3); const maxTelas = inteiro(raw.maxTelas, 25);
  if (!Number.isInteger(profundidade) || profundidade < 1 || profundidade > 6) errors.push('profundidade deve ser um inteiro de 1 a 6');
  if (!Number.isInteger(maxTelas) || maxTelas < 1 || maxTelas > 100) errors.push('maxTelas deve ser um inteiro de 1 a 100');
  if (!repositorioValido(texto(raw.codigo?.repositorio))) errors.push('repositorio deve ser uma URL https://dev.azure.com/... ou um caminho local absoluto');
  if (errors.length) return {ok: false, errors};
  const ds = raw.designSystem ?? {}; const codigo = raw.codigo ?? {};
  return {ok: true, pedido: {
    nome: texto(raw.nome), cliente: texto(raw.cliente), objetivo: texto(raw.objetivo), alvo, urlBase: texto(raw.urlBase),
    telas: texto(raw.telas), jornadas: texto(raw.jornadas), gravacao, login, loginUrl, perfis, explorar: raw.explorar === true || raw.explorar === 'true', profundidade, maxTelas,
    designSystem: {fonte: texto(ds.fonte), versao: texto(ds.versao), regras: texto(ds.regras)},
    codigo: {tecnologias: lista(codigo.tecnologias), repositorio: texto(codigo.repositorio)},
    viewports, perfilCliente: texto(raw.perfilCliente), prazo: texto(raw.prazo), observacoes: texto(raw.observacoes)
  }};
}

// Targets mínimo do reconhecimento: uma tela por caminho ou URL do campo "telas", sem perfis nem estados.
// Telas do mapa de navegação em formato de targets: uma tela por URL, com um estado para cada caminho de cliques.
export function telasDoMapa(mapa) {
  const nos = new Map(mapa.telas.map(n => [n.id, n]));
  const moduloDe = no => {
    if (no.profundidade === 0) return 'Início';
    let n = no; while (n && n.profundidade > 1) n = nos.get(n.pai);
    return (n ?? no).rotulo || (n ?? no).titulo || 'Geral';
  };
  const slug = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const porUrl = new Map(); for (const n of mapa.telas) porUrl.set(n.url, [...(porUrl.get(n.url) ?? []), n]);
  const usados = new Set(); const telas = [];
  for (const [url, grupo] of porUrl) {
    const base = grupo.find(n => !n.passos.length) ?? grupo[0]; const estados = grupo.filter(n => n.passos.length);
    let id = slug(new URL(url).pathname) || 'inicio'; for (let i = 2; usados.has(id); i++) id = `${slug(new URL(url).pathname) || 'inicio'}-${i}`; usados.add(id);
    const ids = new Set(['inicial']);
    const states = estados.map((e, i) => { let eid = slug(e.rotulo) || `estado-${i + 1}`; for (let k = 2; ids.has(eid); k++) eid = `${slug(e.rotulo) || 'estado'}-${k}`; ids.add(eid); return {id: eid, steps: e.passos}; });
    telas.push({id, module: moduloDe(base), title: base.titulo || url, url, readySelector: 'body', ...(states.length ? {states: [{id: 'inicial', steps: []}, ...states]} : {})});
  }
  return telas;
}

export function reconTargets(pedido, finais = {}, {sessoesDir, mapa} = {}) {
  const viewports = (pedido.viewports?.length ? pedido.viewports : ['1366x768']).map(v => { const [width, height] = v.split('x').map(Number); return {width, height}; });
  const base = pedido.urlBase;
  if (mapa) {
    const perfisMapa = sessoesDir ? pedido.perfis ?? [] : [];
    return {locale: 'pt-BR', colorScheme: 'light', viewports,
      ...(perfisMapa.length ? {profiles: perfisMapa.map(id => ({id, storageState: path.join(sessoesDir, `${id}.json`)}))} : {}),
      screens: telasDoMapa(mapa).map(t => ({...t, ...(perfisMapa.length ? {profiles: perfisMapa} : {})}))};
  }
  const tokens = String(pedido.telas ?? '').split(/[\s,;]+/).filter(t => t.startsWith('/') || /^https?:\/\//.test(t));
  const urls = (tokens.length ? tokens : ['/']).map(t => new URL(t, base).href);
  const perfis = sessoesDir ? pedido.perfis ?? [] : [];
  return {locale: 'pt-BR', colorScheme: 'light', viewports,
    ...(perfis.length ? {profiles: perfis.map(id => ({id, storageState: path.join(sessoesDir, `${id}.json`)}))} : {}),
    screens: urls.map((url, i) => ({id: `tela-${i + 1}`, module: 'Reconhecimento', title: url, url, readySelector: 'body', ...(perfis.length ? {profiles: perfis} : {}), ...(finais[url] && finais[url] !== url ? {expectedURL: finais[url]} : {})}))};
}
