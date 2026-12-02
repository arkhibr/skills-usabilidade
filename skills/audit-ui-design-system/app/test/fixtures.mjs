// Coleta sintética no formato do audit.json, e arquivos de entrada válidos, para os testes das etapas.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {finalizeFindings, writeJSON} from '../../scripts/core.mjs';

export const skillDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const tmp = (p = 'app-steps-') => fs.mkdtempSync(path.join(os.tmpdir(), p));
const texto = 'texto com mais de vinte caracteres';

export function writeCollection(dir, coverage) {
  fs.mkdirSync(path.join(dir, 'screens'), {recursive: true}); fs.mkdirSync(path.join(dir, 'snapshots'), {recursive: true});
  fs.writeFileSync(path.join(dir, 'screens/x.png'), 'png');
  writeJSON(path.join(dir, 'snapshots/x.json'), {elements: [{id: 'e1', role: 'link', selector: '.nav', box: {x: 5, y: 40, width: 120, height: 30}}]});
  const raw = [{category: 'design-system', rule: 'ds-token-literal', status: 'confirmed', severity: 'serious', title: 'Cor fora dos tokens', component: 'btn', screen: 'home', state: 'initial', profile: 'anonimo', viewport: '1366x768', selector: '.b', recommendation: 'Ajustar'}];
  writeJSON(path.join(dir, 'audit.json'), {schemaVersion: '1.0', generatedAt: '2026-10-25T00:00:00Z', designSystem: {name: 'DS', sources: [], catalogComplete: true}, signatures: {}, configuration: {}, inventory: {},
    sourceIndex: {consumers: {btn: ['a.css']}}, consistency: {groups: []}, ...finalizeFindings(raw, null), groups: [], designSystemReview: [], warnings: [], limitations: [],
    coverage: coverage ?? [{screen: 'home', state: 'initial', profile: 'anonimo', viewport: '1366x768', kind: 'screen', module: 'Início', status: 'evaluated', screenshot: 'screens/x.png', snapshot: 'snapshots/x.json'}]});
}
export const parecerValido = [{title: texto, observed: texto, interpretation: texto, heuristicRationale: texto, proposal: texto, validation: texto, learning: texto, heuristic: 4, usabilitySeverity: 'medio',
  alternatives: ['outra opção'], screen: 'home', state: 'initial', profile: 'anonimo', viewport: '1366x768', region: {selector: '.nav'}}];
export const parecerInvalido = [{...parecerValido[0], observed: undefined}];
export const targetsValido = {locale: 'pt-BR', viewports: [{width: 1366, height: 768}],
  profiles: [{id: 'gestor', login: {url: 'http://localhost:3000/login', successURL: '/metas'}}],
  screens: [{id: 'home', module: 'Início', title: 'Home', url: 'http://localhost:3000/', readySelector: 'main'}]};
export const dsWcagOnly = () => fs.readFileSync(path.join(skillDir, 'assets/design-system.sem-design-system.json'), 'utf8');
export const pedidoBase = {nome: 'Piloto', cliente: '', objetivo: '', alvo: 'homologacao', urlBase: '', telas: '/', jornadas: '', gravacao: 'nao', login: 'sem-login', perfis: [],
  designSystem: {fonte: '', versao: '', regras: ''}, codigo: {tecnologias: [], repositorio: ''}, viewports: ['1366x768'], perfilCliente: '', prazo: '', observacoes: ''};
