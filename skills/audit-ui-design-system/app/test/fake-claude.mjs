#!/usr/bin/env node
// Imita `claude -p` nos testes: lê o prompt de stdin, grava os arquivos de FAKE_CLAUDE_WRITE e emite linhas stream-json.
import fs from 'node:fs';
import path from 'node:path';
let prompt = '';
for await (const chunk of process.stdin) prompt += chunk;
if (process.env.FAKE_CLAUDE_SLEEP) await new Promise(r => setTimeout(r, Number(process.env.FAKE_CLAUDE_SLEEP)));
console.log(JSON.stringify({type: 'system', args: process.argv.slice(2), prompt}));
for (const [file, content] of Object.entries(JSON.parse(process.env.FAKE_CLAUDE_WRITE ?? '{}'))) {
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
}
console.log(JSON.stringify({type: 'result', result: 'feito'}));
if (process.env.FAKE_CLAUDE_EXIT) process.exit(Number(process.env.FAKE_CLAUDE_EXIT));
