// Run before each deploy: checks every offline file exists and gives the service worker a new
// version, so phones pick up the new site instead of a cached one.
import { readFile, writeFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { syncFaq, visibleFaq } from './faq-jsonld.mjs';

const pub = fileURLToPath(new URL('../../public/', import.meta.url));
let sw = await readFile(pub + 'sw.js', 'utf8');
const shell = [...sw.match(/const SHELL = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]).filter(f => f !== './');
const missing = [];
for (const f of shell) { try { await access(pub + f); } catch { missing.push(f); } }
if (missing.length) { console.error('Missing files listed in sw.js:', missing.join(', ')); process.exit(1); }
const v = 'bakaitiwrapped-' + new Date().toISOString().replace(/\D/g, '').slice(0, 12);
sw = sw.replace(/const VERSION = '[^']+';/, `const VERSION = '${v}';`);
await writeFile(pub + 'sw.js', sw);
// The FAQ search engines read must match the FAQ visitors see, and the release badge shows package.json's version.
const { version } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
const index = (await readFile(pub + 'index.html', 'utf8')).replace(/(data-version>)v[^<]*</, `$1v${version}<`);
await writeFile(pub + 'index.html', syncFaq(index));
console.log(`Ready to deploy. Service worker version: ${v}. ${shell.length} offline files checked, ${visibleFaq(index).length} FAQ answers in sync, release badge v${version}.`);
