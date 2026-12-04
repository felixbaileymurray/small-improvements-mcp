import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadToken, KEYCHAIN_SERVICE } from '../server/token.js';
import { SiError } from '../server/client.js';
import { TOKEN } from './helpers.js';

const execOk = (calls) => (file, args, opts, cb) => {
  calls.push({ file, args });
  cb(null, `${TOKEN}\n`);
};

test('env source is the default', async () => {
  assert.equal(await loadToken({ SI_API_TOKEN: TOKEN }), TOKEN);
  assert.equal(await loadToken({ SI_API_TOKEN: TOKEN, SI_TOKEN_SOURCE: 'env' }), TOKEN);
});

test('keychain source calls /usr/bin/security without a shell and trims output', async () => {
  const calls = [];
  const token = await loadToken({ SI_TOKEN_SOURCE: 'keychain', SI_API_TOKEN: 'ignored' }, { platform: 'darwin', execFileFn: execOk(calls) });
  assert.equal(token, TOKEN);
  assert.deepEqual(calls, [{ file: '/usr/bin/security', args: ['find-generic-password', '-s', KEYCHAIN_SERVICE, '-w'] }]);
});

test('keychain source fails closed off macOS and on lookup errors, without leaking output', async () => {
  await assert.rejects(loadToken({ SI_TOKEN_SOURCE: 'keychain' }, { platform: 'linux' }), SiError);
  const failing = (file, args, opts, cb) => cb(new Error(`security: ${TOKEN}`), '', '');
  await assert.rejects(loadToken({ SI_TOKEN_SOURCE: 'keychain' }, { platform: 'darwin', execFileFn: failing }), (e) => {
    assert.ok(e instanceof SiError);
    assert.ok(!e.message.includes(TOKEN));
    return true;
  });
});

test('unknown token source is rejected', async () => {
  await assert.rejects(loadToken({ SI_TOKEN_SOURCE: 'file' }), SiError);
});
