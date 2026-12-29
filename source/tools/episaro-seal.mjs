/* Encrypts Episaro packs into ../episaro.sealed.json, the only form in which that content may enter this public repository.
   node tools/episaro-seal.mjs pack.json [more.json ...]            seal with the current public key; needs no password
   node tools/episaro-seal.mjs --new-password out.txt pack.json ... make a new key and password (written to out.txt, keep it out of the repo)
   Pass EVERY pack each time: the file holds only what is given. A pack may list "removed": [ids] to take things off the devices.
   An item may carry files: [{"path": "/abs/image.png", "name": "Shown.png"}]; each goes encrypted to ../episaro-files/<random>.bin.
   Their keys are remembered in files.json beside the first pack (keep that folder private), so unchanged files are not sealed again.
   Each file has a fresh AES-256-GCM key wrapped with RSA-OAEP; the private key is in the file, encrypted with a key derived from the password. */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../../episaro.sealed.json', import.meta.url)), BIN = fileURLToPath(new URL('../../episaro-files/', import.meta.url)), S = crypto.subtle, RSA = { name: 'RSA-OAEP', hash: 'SHA-256' };
const b64 = b => Buffer.from(b).toString('base64'), rnd = n => crypto.getRandomValues(new Uint8Array(n)), utf = s => new TextEncoder().encode(s);
const args = process.argv.slice(2).filter(f => !f.endsWith('files.json'));
let head;
if (args[0] === '--new-password') {
  args.shift(); const file = args.shift(), abc = 'abcdefghjkmnpqrstuvwxyz23456789'; let pw = '';
  while (pw.length < 20) { const [n] = rnd(1); if (n < 248) pw += abc[n % 31] } // about 99 bits, so guessing offline is hopeless
  const pair = await S.generateKey({ ...RSA, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['encrypt', 'decrypt']);
  const salt = rnd(16), iv = rnd(12), iter = 600000;
  const kek = await S.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, await S.importKey('raw', utf(pw), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const pub = await S.exportKey('spki', pair.publicKey);
  head = { v: 1, kid: Buffer.from(await S.digest('SHA-256', pub)).toString('hex').slice(0, 16), pub: b64(pub), salt: b64(salt), iter, privIv: b64(iv), priv: b64(await S.encrypt({ name: 'AES-GCM', iv }, kek, await S.exportKey('pkcs8', pair.privateKey))) };
  writeFileSync(file, pw.match(/.{4}/g).join('-') + '\n', { mode: 0o600 });
} else {
  if (!existsSync(OUT)) throw Error('No sealed file yet: use --new-password first');
  const { v, kid, pub, salt, iter, privIv, priv } = JSON.parse(readFileSync(OUT, 'utf8')); head = { v, kid, pub, salt, iter, privIv, priv };
}
if (!args.length) throw Error('Give at least one pack');
const packs = args.map(f => JSON.parse(readFileSync(f, 'utf8'))), docs = new Map();
for (const p of packs) { if (p.app !== 'episaro' || !Array.isArray(p.docs)) throw Error('Not an Episaro pack'); p.docs.forEach(d => docs.set(d.id, d)) }
for (const d of docs.values()) {
  if (!/^\w{1,40}$/.test(d.id) || d.id === 'umumi' || !['folder', 'episode', 'item'].includes(d.kind)) throw Error('Bad record: ' + d.id);
  if (d.kind !== 'folder' && docs.get(d.folder)?.kind !== 'folder' || d.kind === 'item' && d.episode && docs.get(d.episode)?.kind !== 'episode') throw Error('Folder or episode missing for ' + d.id);
}
const BOOK = join(dirname(args[0]), 'files.json'), book = existsSync(BOOK) ? JSON.parse(readFileSync(BOOK, 'utf8')) : {}, used = new Set();
const TYPE = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', mp3: 'audio/mpeg', wav: 'audio/wav', mp4: 'video/mp4', pdf: 'application/pdf' };
mkdirSync(BIN, { recursive: true });
for (const d of docs.values()) if (d.files) d.files = await Promise.all(d.files.map(async f => {
  const ct = TYPE[f.name.split('.').pop().toLowerCase()]; if (!ct) throw Error('Unknown file type: ' + f.name);
  const body = readFileSync(f.path), sum = Buffer.from(await S.digest('SHA-256', body)).toString('hex');
  const e = book[sum] ||= { key: Buffer.from(rnd(12)).toString('hex'), k: b64(rnd(32)), iv: b64(rnd(12)) }, out = join(BIN, e.key + '.bin');
  if (!existsSync(out)) writeFileSync(out, new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv: Buffer.from(e.iv, 'base64') }, await S.importKey('raw', Buffer.from(e.k, 'base64'), 'AES-GCM', false, ['encrypt']), body)));
  used.add(e.key + '.bin'); return { key: e.key, name: f.name, ct, size: body.length, k: e.k, iv: e.iv };
}));
writeFileSync(BOOK, JSON.stringify(book, null, 1));
for (const f of readdirSync(BIN)) if (f.endsWith('.bin') && !used.has(f)) unlinkSync(join(BIN, f));
const text = JSON.stringify({ app: 'episaro', version: 1, docs: [...docs.values()], removed: packs.flatMap(p => p.removed || []).filter(id => !docs.has(id)) });
const iv = rnd(12), raw = rnd(32), key = await S.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
const pub = await S.importKey('spki', Buffer.from(head.pub, 'base64'), RSA, false, ['encrypt']);
const data = b64(await S.encrypt({ name: 'AES-GCM', iv }, key, utf(text)));
writeFileSync(OUT, JSON.stringify({ ...head, stamp: Buffer.from(rnd(4)).toString('hex'), key: b64(await S.encrypt(RSA, pub, raw)), iv: b64(iv), data }) + '\n');
console.log(`sealed ${docs.size} records, key ${head.kid}`);
