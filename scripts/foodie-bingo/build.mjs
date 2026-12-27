// Builds the passcode-protected page at /FoodieBingo.
//
//   node scripts/foodie-bingo/build.mjs <private-folder>
//
// This repo is public, so the page's content is encrypted before it lands in
// site/. The readable sources live in the private folder, which is never
// committed: card.html (prototype), design.html (spec sheet), hook.js,
// shell.{html,css,js} (walkthrough) and passcode.txt.
// To change the passcode, edit passcode.txt and run this again. Copies already
// in git history stay readable with the old passcode.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createHash, webcrypto as wc } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = process.argv[2];
if (!src) throw Error('Pass the private source folder.');
const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, '../../site');
const read = f => readFileSync(join(src, f), 'utf8');
const swap = (text, from, to) => {
  if (text.split(from).length !== 2) throw Error('Expected exactly one: ' + from.slice(0, 60));
  return text.replace(from, () => to);
};

const code = read('passcode.txt').toLowerCase().replace(/[^a-z0-9]/g, '');
// The encrypted files are public, so guesses are unlimited: insist on length.
if (code.length < 12) throw Error('Passcode needs at least 12 letters and numbers.');

const iterations = 600000;
const salt = wc.getRandomValues(new Uint8Array(16));
const base = await wc.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
const raw = await wc.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, 256);
const key = await wc.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
const seal = async buf => {
  const iv = wc.getRandomValues(new Uint8Array(12));
  return Buffer.concat([iv, Buffer.from(await wc.subtle.encrypt({ name: 'AES-GCM', iv }, key, buf))]);
};

// The prototype runs untouched unless its address ends in #demo. Then the
// walkthrough can set its state, and the visitor's saved progress is left alone.
let card = read('card.html');
card = swap(card, "const save=()=>{try{", "const DEMO=location.hash==='#demo';const save=()=>{if(DEMO)return;try{");
card = swap(card, "try{old=JSON.parse(localStorage.getItem('foodie-done'))}catch{}", "if(!DEMO)try{old=JSON.parse(localStorage.getItem('foodie-done'))}catch{}");
card = swap(card, '\n}\n</script></body></html>', '\nif(DEMO){\n' + read('hook.js') + '\n}\n}\n</script></body></html>');

const fonts = card.match(/@font-face\{[^}]+\}/g).join('');
const shell = JSON.stringify({ title: 'Foodie Bingo', css: fonts + read('shell.css'), html: read('shell.html'), js: read('shell.js') });

const out = join(site, 'assets/foodie-bingo');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const files = {};
for (const [name, text] of Object.entries({ shell, card, design: read('design.html') })) {
  const data = await seal(gzipSync(text, { level: 9 }));
  const file = createHash('sha256').update(data).digest('hex').slice(0, 16) + '.bin';
  writeFileSync(join(out, file), data);
  files[name] = '/assets/foodie-bingo/' + file;
  console.log(name, file, (data.length / 1e6).toFixed(2) + ' MB');
}
const vault = { salt: Buffer.from(salt).toString('base64'), iterations, check: (await seal(Buffer.from('ok'))).toString('base64'), files };
writeFileSync(join(site, 'FoodieBingo.html'), swap(readFileSync(join(here, 'gate.html'), 'utf8'), '/*VAULT*/null', JSON.stringify(vault)));
