import { execFile } from 'node:child_process';
import { SiError } from './client.js';

export const KEYCHAIN_SERVICE = 'small-improvements-mcp';

function readKeychain(execFileFn) {
  return new Promise((resolve, reject) => {
    execFileFn(
      '/usr/bin/security',
      ['find-generic-password', '-s', KEYCHAIN_SERVICE, '-w'],
      { timeout: 10_000, maxBuffer: 64 * 1024 },
      (err, stdout) => {
        if (err) return reject(new SiError(`No token found in macOS Keychain for service "${KEYCHAIN_SERVICE}".`));
        resolve(String(stdout).trim());
      },
    );
  });
}

export async function loadToken(env = process.env, { platform = process.platform, execFileFn = execFile } = {}) {
  const source = (env.SI_TOKEN_SOURCE ?? '').trim().toLowerCase();
  if (source === 'keychain') {
    if (platform !== 'darwin') throw new SiError('SI_TOKEN_SOURCE=keychain works only on macOS. Use SI_API_TOKEN instead.');
    return readKeychain(execFileFn);
  }
  if (source !== '' && source !== 'env') throw new SiError('SI_TOKEN_SOURCE must be "keychain" or "env".');
  return env.SI_API_TOKEN;
}
