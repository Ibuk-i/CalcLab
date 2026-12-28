import { execFileSync } from 'node:child_process';
import { createHash, sign, verify, createPublicKey } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const key = process.env.SIGNING_KEY;
delete process.env.SIGNING_KEY;
const version = execFileSync('git', ['rev-list', '--count', 'HEAD'], { encoding: 'utf8' }).trim();
const zip = execFileSync('zip', ['-q', '-X', '-r', '-', 'index.html', 'assets', 'icon.svg',
  'pwa-192x192.png', 'pwa-512x512.png', 'manifest.webmanifest'], { cwd: 'dist', maxBuffer: 8 * 1024 * 1024 });
const hash = createHash('sha256').update(zip).digest('hex');
const payload = 'calclab-v1:' + version + ':' + hash;
const signature = sign('sha256', Buffer.from(payload), key);
const publicKey = createPublicKey({
  key: Buffer.from(readFileSync('android/app/src/main/assets/content-key.txt','utf8').trim(), 'base64'),
  format: 'der', type: 'spki',
});
if (!verify('sha256', Buffer.from(payload), publicKey, signature)) throw Error('Unexpected signing key');
writeFileSync('dist/' + hash + '.zip', zip);
writeFileSync('dist/android-v1.txt', payload + ':' + signature.toString('base64'));
