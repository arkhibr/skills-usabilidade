// Orquestra as etapas, aplica a política de erro e emite eventos. Estado e eventos ficam em arquivos da execução.
import fs from 'node:fs';
import path from 'node:path';
import * as stepsReais from './steps.mjs';
import {readRun, updateEstado} from './runs.mjs';

export async function runPipeline({outRoot, id, skillDir, emit = () => {}, signal, claudeBin, steps = stepsReais, writePortal, sessoesDir}) {
  const {pedido} = readRun(outRoot, id); const runDir = path.join(outRoot, id);
  fs.mkdirSync(path.join(runDir, 'log'), {recursive: true});
  const eventos = path.join(runDir, 'log', 'eventos.jsonl');
  const publicar = evento => { fs.appendFileSync(eventos, JSON.stringify(evento) + '\n'); emit(evento); };
  const ctx = {outRoot, id, runDir, pedido, skillDir, emit: publicar, signal, claudeBin, ...(sessoesDir ? {sessoesDir} : {})};
  const avisos = []; let contagens;
  updateEstado(outRoot, id, {status: 'em-execucao', iniciadoEm: new Date().toISOString(), bloqueios: []});

  const encerrar = (status, bloqueios = []) => {
    // O clone é só material de trabalho: código do cliente não fica na pasta de saída.
    fs.rmSync(path.join(runDir, 'codigo'), {recursive: true, force: true});
    const estado = updateEstado(outRoot, id, {status, etapa: null, concluidoEm: new Date().toISOString(), bloqueios, ...(avisos.length ? {avisos} : {}), ...(contagens ? {contagens} : {})});
    return estado;
  };
  const rodar = async (nome, fn) => {
    updateEstado(outRoot, id, {etapa: nome}); publicar({tipo: 'etapa', etapa: nome, status: 'iniciada'});
    let r;
    try { r = await fn(); } catch (error) { r = {ok: false, bloqueios: [`Falha inesperada na etapa ${nome}: ${error.message}`]}; }
    publicar({tipo: 'etapa', etapa: nome, status: r.ok ? 'concluida' : 'falhou'});
    return r;
  };
  const regenerarPortal = async () => (writePortal ?? (await import('./portal.mjs')).writePortal)(outRoot);
  // A lista do portal precisa refletir o estado final, também nas execuções bloqueadas ou canceladas.
  const fim = async (status, bloqueios) => {
    const estado = encerrar(status, bloqueios);
    try { await regenerarPortal(); } catch (error) { publicar({tipo: 'log', linha: `Portal não regenerado: ${error.message}`}); }
    publicar({tipo: 'fim', status}); return estado;
  };
  const interrompida = () => signal?.aborted;

  const criticas = [['ambiente', () => steps.checkEnvironment(ctx)], ['login', () => steps.loginProfiles(ctx)], ['exploracao', () => steps.explore(ctx)], ['reconhecimento', () => steps.recon(ctx)], ['coleta', () => steps.collect(ctx)]];
  for (const [nome, fn] of criticas) {
    const r = await rodar(nome, fn);
    if (interrompida(r)) return fim('cancelada');
    if (!r.ok) return fim('bloqueada', r.bloqueios);
    if (nome === 'coleta') contagens = r.dados;
  }
  const loc = await rodar('localizacao', () => steps.locate(ctx));
  if (interrompida(loc)) return fim('cancelada');
  if (!loc.ok) avisos.push(...loc.bloqueios);

  let r = await rodar('parecer', () => steps.parecer(ctx));
  if (interrompida(r)) return fim('cancelada');
  if (!r.ok) return fim('bloqueada', r.bloqueios);

  r = await rodar('finalizacao', () => steps.finalizeRun(ctx));
  if (interrompida(r)) return fim('cancelada');
  if (!r.ok && r.dados?.recusa) {
    const mensagem = r.bloqueios.join('\n');
    const correcao = await rodar('parecer', () => steps.parecer(ctx, mensagem));
    if (interrompida(correcao)) return fim('cancelada');
    if (!correcao.ok) return fim('bloqueada', correcao.bloqueios);
    r = await rodar('finalizacao', () => steps.finalizeRun(ctx));
    if (interrompida(r)) return fim('cancelada');
  }
  if (!r.ok) return fim('bloqueada', r.bloqueios);

  fs.copyFileSync(path.join(runDir, 'final', 'report.html'), path.join(runDir, 'index.html'));
  if (fs.existsSync(path.join(runDir, 'mapa-navegacao.md'))) fs.copyFileSync(path.join(runDir, 'mapa-navegacao.md'), path.join(runDir, 'final', 'mapa-navegacao.md'));
  encerrar('concluida');
  await rodar('portal', async () => { await regenerarPortal(); return {ok: true, bloqueios: []}; });
  const final = updateEstado(outRoot, id, {etapa: null});
  publicar({tipo: 'fim', status: 'concluida'});
  return final;
}
