#!/usr/bin/env node
// Executa a esteira completa sem servidor, para a skill (Claude Code) ou para a linha de comando.
// Uso: node app/run.mjs --pedido <pedido.json> [--saida <pasta>] [--validar]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {validatePedido} from './pedido.mjs';
import {createRun} from './runs.mjs';
import {runPipeline} from './pipeline.mjs';
import {writePortal as writePortalPadrao} from './portal.mjs';
import {skillRoot, readJSON} from '../scripts/core.mjs';
import {LANE_DISPLAY, LANE_LABELS} from '../scripts/lanes.mjs';

const PADRAO = path.join(os.homedir(), 'avaliacoes-heuristicas');
const SAIDAS = {concluida: 0, bloqueada: 2, cancelada: 3};
const ajuda = `Uso: node app/run.mjs --pedido <pedido.json> [--saida <pasta>] [--validar]
  --pedido   arquivo JSON com os parâmetros da avaliação (os mesmos campos da tela)
  --saida    pasta dos resultados (padrão ${PADRAO})
  --validar  só valida o pedido, sem executar
  --sinal    <arquivo> cria o arquivo de sinal do login (o mesmo que a tela faz com "Concluí o login")
Saída, uma linha por evento:
  EXECUCAO id=<id> pasta=<pasta>
  ETAPA <nome> iniciada|concluida|falhou
  AGUARDANDO_LOGIN perfil=<p> url=<url> sinal=<arquivo>   rode run.mjs --sinal <arquivo> quando a pessoa concluir o login
  FIM status=concluida|bloqueada|cancelada
  BLOQUEIO | AVISO | CONTAGENS | FILAS | RELATORIO | PORTAL | MAPA   resumo final
Código de saída: 0 concluída, 1 erro de uso ou pedido inválido, 2 bloqueada, 3 cancelada.`;

export function formatarEvento(evento, {runDir}) {
  if (evento.tipo === 'etapa') return `ETAPA ${evento.etapa} ${evento.status}`;
  if (evento.tipo === 'aguardando-login') return `AGUARDANDO_LOGIN perfil=${evento.perfil} url=${evento.url} sinal=${path.join(runDir, `login-${evento.perfil}.pronto`)}`;
  if (evento.tipo === 'log') return `  ${evento.linha}`;
  if (evento.tipo === 'fim') return `FIM status=${evento.status}`;
  return null;
}

export async function executar({pedido, saida, skillDir = skillRoot, emit = () => {}, signal, pipeline = runPipeline, writePortal, claudeBin, sessoesDir, aoCriar = () => {}}) {
  const v = validatePedido(pedido);
  if (!v.ok) throw new Error(v.errors.join('; '));
  const {id, dir: runDir} = createRun(saida, v.pedido); aoCriar({id, runDir});
  const estado = await pipeline({outRoot: saida, id, skillDir, emit, signal, claudeBin, sessoesDir, writePortal: writePortal ?? writePortalPadrao});
  return {id, runDir, estado};
}

export function resumoFinal(saida, runDir, estado) {
  const linhas = [];
  for (const b of estado.bloqueios ?? []) linhas.push(`BLOQUEIO ${b}`);
  for (const a of estado.avisos ?? []) linhas.push(`AVISO ${a}`);
  const c = estado.contagens; if (c) linhas.push(`CONTAGENS avaliadas=${c.avaliadas} parciais=${c.parciais} falhas=${c.falhas}`);
  const audit = path.join(runDir, 'final', 'audit.json');
  if (fs.existsSync(audit)) {
    const achados = readJSON(audit).findings ?? [];
    linhas.push('FILAS ' + LANE_DISPLAY.map(l => `${LANE_LABELS[l]}=${achados.filter(f => f.lane === l).length}`).join(' '));
  }
  if (estado.status === 'concluida') linhas.push(`RELATORIO ${path.join(runDir, 'index.html')}`);
  linhas.push(`PORTAL ${path.join(saida, 'index.html')}`);
  if (fs.existsSync(path.join(runDir, 'mapa-navegacao.md'))) linhas.push(`MAPA ${path.join(runDir, 'mapa-navegacao.md')}`);
  return linhas;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const args = {}; const a = process.argv.slice(2);
    for (let i = 0; i < a.length; i++) {
      if (a[i] === '--ajuda' || a[i] === '--help') args.ajuda = true;
      else if (a[i] === '--validar') args.validar = true;
      else if (a[i] === '--pedido' || a[i] === '--saida' || a[i] === '--sinal') { if (!a[i + 1]) throw new Error(`Opção sem valor: ${a[i]}`); args[a[i].slice(2)] = a[++i]; }
      else throw new Error(`Opção desconhecida: ${a[i]}`);
    }
    if (args.ajuda) { console.log(ajuda); process.exit(0); }
    if (args.sinal) { fs.mkdirSync(path.dirname(path.resolve(args.sinal)), {recursive: true}); fs.writeFileSync(path.resolve(args.sinal), ''); console.log(`OK sinal gravado ${path.resolve(args.sinal)}`); process.exit(0); }
    if (!args.pedido) throw new Error('Informe o pedido com --pedido <arquivo.json>.');
    const arquivo = path.resolve(args.pedido);
    if (!fs.existsSync(arquivo)) throw new Error(`Arquivo de pedido não encontrado: ${arquivo}`);
    const pedido = readJSON(arquivo);
    if (args.validar) {
      const v = validatePedido(pedido);
      if (v.ok) { console.log('OK pedido válido'); process.exit(0); }
      for (const e of v.errors) console.log(`ERRO ${e}`); process.exit(1);
    }
    const saida = path.resolve((args.saida ?? PADRAO).replace(/^~(?=\/|$)/, os.homedir()));
    const ac = new AbortController(); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => ac.abort());
    let ctx;
    const r = await executar({pedido, saida, signal: ac.signal,
      aoCriar: c => { ctx = c; console.log(`EXECUCAO id=${c.id} pasta=${c.runDir}`); },
      emit: e => { const l = formatarEvento(e, ctx); if (l !== null) console.log(l); }});
    for (const l of resumoFinal(saida, r.runDir, r.estado)) console.log(l);
    process.exit(SAIDAS[r.estado.status] ?? 1);
  } catch (error) { console.error(error.message); process.exit(1); }
}
