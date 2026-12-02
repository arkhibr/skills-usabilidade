#!/usr/bin/env node
// Regera report.html, summary.md e findings.csv a partir de um audit.json da coleta ou da finalização.
// As capturas são lidas da pasta screens/ ao lado do audit.json.
import fs from 'node:fs';
import path from 'node:path';
import {readJSON, assert} from './core.mjs';
import {renderMarkdown, renderCSV} from './report.mjs';
import {renderSelfContained} from './images.mjs';
const args = Object.fromEntries(Array.from({length: Math.floor((process.argv.length - 2) / 2)}, (_, i) => [process.argv[2 + i * 2], process.argv[3 + i * 2]]));
try {
  assert(args['--input'] && args['--output'], 'Use --input audit.json --output /diretorio.');
  const input = path.resolve(args['--input']); const result = readJSON(input);
  assert(['1.0', '2.0'].includes(result.schemaVersion) && result.findings && result.coverage && result.limitations, 'audit.json inválido.');
  const out = path.resolve(args['--output']);
  const html = await renderSelfContained(result, {screensDir: path.join(path.dirname(input), 'screens')});
  fs.mkdirSync(out, {recursive: true});
  fs.writeFileSync(path.join(out, 'report.html'), html);
  fs.writeFileSync(path.join(out, 'summary.md'), renderMarkdown(result));
  fs.writeFileSync(path.join(out, 'findings.csv'), renderCSV(result));
  console.log(JSON.stringify({report: path.join(out, 'report.html')}));
} catch (error) {console.error('Relatório não gerado: ' + error.message); process.exitCode = 1;}
