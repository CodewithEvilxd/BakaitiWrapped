// Local dev server for public/. Applies the same headers as Cloudflare Pages (_headers),
// so the security policy is tested locally too. Usage: npm run dev  (PORT=8080 by default)
import http from 'node:http';
import { networkInterfaces } from 'node:os';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../public/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml' };

async function headerRules() {
  const rules = []; let cur = null;
  for (const line of (await readFile(join(ROOT, '_headers'), 'utf8')).split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) { cur = { pat: line.trim(), h: {} }; rules.push(cur); }
    else if (cur) { const i = line.indexOf(':'); cur.h[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  }
  return rules;
}
const matches = (pat, path) => new RegExp('^' + pat.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(path);

export async function serve(port = Number(process.env.PORT) || 8080) {
  const rules = await headerRules();
  const server = http.createServer(async (req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    // The usage counter (functions/api/count.js) runs on Cloudflare only: locally it just answers.
    if (path === '/api/count') { req.resume(); res.writeHead(204, { 'Cache-Control': 'no-store' }).end(); return; }
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    const headers = {};
    for (const r of rules) if (matches(r.pat, path)) Object.assign(headers, r.h);
    try {
      if (!(await stat(file)).isFile()) throw 0;
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', ...headers });
      res.end(await readFile(file));
    } catch {
      res.writeHead(404, { 'Content-Type': TYPES['.html'], ...headers });
      res.end(await readFile(join(ROOT, '404.html')));
    }
  });
  await new Promise(r => server.listen(port, r));
  return server;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = await serve();
  const port = s.address().port;
  console.log(`BakaitiWrapped running at:\n  This computer:   http://localhost:${port}`);
  // Addresses other phones and laptops on the same Wi-Fi can open.
  const lan = Object.values(networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address);
  for (const ip of lan) console.log(`  Same Wi-Fi:      http://${ip}:${port}`);
  if (lan.length) console.log('  (On other devices, sharing and offline mode need https, so they fall back to download.)');
}
