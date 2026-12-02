import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright';
import {runNode} from '../proc.mjs';
import {tmp, skillDir} from './fixtures.mjs';

const navegador = fs.existsSync(process.env.AUDIT_BROWSER_EXECUTABLE ?? chromium.executablePath());
const script = path.join(skillDir, 'app', 'login-manual.mjs');
const site = async () => { const s = http.createServer((q, r) => { r.writeHead(200, {'set-cookie': 'sessao=abc123; Path=/', 'content-type': 'text/html'}); r.end('<h1>entrar</h1>'); }); await new Promise(r => s.listen(0, '127.0.0.1', r)); return s; };

test('login-manual: espera o sinal, grava a sessão com permissão 0600 e sai com 0', {skip: !navegador, timeout: 60000}, async () => {
  const s = await site(); const dir = tmp('login-'); const out = path.join(dir, 'sessoes', 'gestor.json'); const sinal = path.join(dir, 'pronto');
  try {
    setTimeout(() => fs.writeFileSync(sinal, ''), 1500);
    const r = await runNode(script, ['--url', `http://127.0.0.1:${s.address().port}/entrar`, '--out', out, '--sinal', sinal], {onLine() {}, env: {AUDIT_LOGIN_HEADLESS: '1'}});
    assert.equal(r.code, 0, r.stderr);
    assert.ok(JSON.parse(fs.readFileSync(out, 'utf8')).cookies.some(c => c.name === 'sessao' && c.value === 'abc123'));
    assert.equal((fs.statSync(out).mode & 0o777).toString(8), '600');
  } finally { s.close(); }
});
test('login-manual: recusa gravar a sessão dentro da pasta da skill', async () => {
  const dir = tmp('login-'); const r = await runNode(script, ['--url', 'http://127.0.0.1:1/', '--out', path.join(skillDir, 'sessao.json'), '--sinal', path.join(dir, 'p')], {onLine() {}, env: {AUDIT_LOGIN_HEADLESS: '1'}});
  assert.notEqual(r.code, 0); assert.match(r.stderr, /fora da pasta da skill/);
});
test('login-manual: sem sinal dentro do prazo falha com mensagem clara', {skip: !navegador, timeout: 60000}, async () => {
  const s = await site(); const dir = tmp('login-');
  try {
    const r = await runNode(script, ['--url', `http://127.0.0.1:${s.address().port}/`, '--out', path.join(dir, 's.json'), '--sinal', path.join(dir, 'nunca'), '--prazo-ms', '1500'], {onLine() {}, env: {AUDIT_LOGIN_HEADLESS: '1'}});
    assert.notEqual(r.code, 0); assert.match(r.stderr, /Tempo esgotado esperando o login/); assert.ok(!fs.existsSync(path.join(dir, 's.json')));
  } finally { s.close(); }
});
