import { createCipheriv, randomBytes, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// Only use with private, original photo fixtures. Read results locally with
// the same original file. Never publish device screenshots or plaintext OCR.
const [, , id, source] = process.argv;
const log = readFileSync(source + '.log', 'utf8');
const key = createHash('sha256').update(readFileSync('calclab-math.png')).digest();
const iv = randomBytes(12);
const cipher = createCipheriv('aes-256-gcm', key, iv);
const report = log.split('\n').filter(line => /^(Review:|Display:|Status:|FAILED|PASS |Fixture:|Test line|Image metrics:|Reading:)/.test(line));
const body = Buffer.concat([iv, cipher.update(report.join('\n')), cipher.final(), cipher.getAuthTag()]);
console.log('PhotoReport', id, source, body.toString('base64'));
