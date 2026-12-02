import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {parseLoginArgs, resolveProfile} from '../login.mjs';
import {skillRoot} from '../core.mjs';

const targets = {profiles: [{id: 'gestor', login: {url: 'https://app.example.com/login', successURL: '/inicio', steps: []}}, {id: 'sem-login'}], screens: [{id: 'a', url: 'https://example.com'}]};
test('login: argumentos', () => {
  const args = parseLoginArgs(['--targets', 't.json', '--profile', 'gestor', '--out', '/tmp/s.json']);
  assert.deepEqual(args, {targets: 't.json', profile: 'gestor', out: '/tmp/s.json'});
  assert.throws(() => parseLoginArgs(['--targets', 't.json']), /Falta --profile/);
  assert.throws(() => parseLoginArgs(['--x', '1']), /desconhecida/);
});
test('login: resolve perfil e recusa saída dentro da skill', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-audit-login-'));
  try {
    const file = path.join(dir, 'targets.json'); fs.writeFileSync(file, JSON.stringify(targets));
    const out = path.join(dir, 's.json');
    assert.equal(resolveProfile({targets: file, profile: 'gestor', out}).profile.id, 'gestor');
    assert.throws(() => resolveProfile({targets: file, profile: 'inexistente', out}), /inexistente/);
    assert.throws(() => resolveProfile({targets: file, profile: 'sem-login', out}), /login/);
    assert.throws(() => resolveProfile({targets: file, profile: 'gestor', out: path.join(skillRoot, 's.json')}), /fora da pasta da skill/);
  } finally {fs.rmSync(dir, {recursive: true, force: true});}
});
