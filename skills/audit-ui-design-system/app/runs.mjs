// Armazenamento das execuções: uma pasta por id, com pedido.json e estado.json.
import fs from 'node:fs';
import path from 'node:path';
import {readJSON} from '../scripts/core.mjs';

const pad = n => String(n).padStart(2, '0');
const letras = () => Array.from({length: 4}, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join('');
export function newRunId(now = new Date()) {
  const d = now;
  return `p${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}${letras()}`;
}
// Escreve por arquivo temporário e rename, para nunca deixar JSON truncado se o app cair.
function writeAtomic(file, value) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n'); fs.renameSync(tmp, file);
}
const runDir = (outRoot, id) => path.join(outRoot, id);

export function createRun(outRoot, pedido) {
  const id = newRunId(); const dir = runDir(outRoot, id);
  try { fs.mkdirSync(dir, {recursive: true}); writeAtomic(path.join(dir, 'pedido.json'), pedido); }
  catch (error) { throw new Error(`Não foi possível gravar em ${outRoot}: ${error.message}`); }
  writeAtomic(path.join(dir, 'estado.json'), {status: 'criada', etapa: null, criadoEm: new Date().toISOString(), bloqueios: []});
  return {id, dir};
}
export function readRun(outRoot, id) {
  const dir = runDir(outRoot, id);
  return {pedido: readJSON(path.join(dir, 'pedido.json')), estado: readJSON(path.join(dir, 'estado.json'))};
}
export function updateEstado(outRoot, id, patch) {
  const {estado} = readRun(outRoot, id); const next = {...estado, ...patch};
  writeAtomic(path.join(runDir(outRoot, id), 'estado.json'), next); return next;
}
export function duplicateRun(outRoot, id) { return createRun(outRoot, readRun(outRoot, id).pedido); }
export function listRuns(outRoot) {
  if (!fs.existsSync(outRoot)) return [];
  const runs = [];
  for (const id of fs.readdirSync(outRoot)) {
    if (!fs.existsSync(path.join(outRoot, id, 'estado.json'))) continue;
    const {pedido, estado} = readRun(outRoot, id);
    const index = path.join(outRoot, id, 'index.html');
    runs.push({id, nome: pedido.nome, cliente: pedido.cliente, status: estado.status, criadoEm: estado.criadoEm, bloqueios: estado.bloqueios,
      ...(estado.status === 'concluida' && fs.existsSync(index) ? {relatorio: index} : {})});
  }
  return runs.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
}
