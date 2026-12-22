// Sirve dist/ y la API con una base local en .datos-local/. Uso: npm run dev
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { usarBase } from '../servidor/db.mjs';
import { crearBaseLocal } from '../servidor/base-local.mjs';
import { manejar } from '../servidor/api.mjs';

const raiz = fileURLToPath(new URL('../', import.meta.url));
if (existsSync(join(raiz, '.env'))) process.loadEnvFile(join(raiz, '.env'));
process.env.SESSION_SECRET ||= randomBytes(48).toString('base64url');
// MEMORIA=1 usa una base vacía que se descarta al cerrar, para probar sin tocar .datos-local.
if (process.env.MEMORIA) usarBase(await crearBaseLocal());
else { await mkdir(join(raiz, '.datos-local'), { recursive: true }); usarBase(await crearBaseLocal(join(raiz, '.datos-local/pg'))); }

const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.avif': 'image/avif', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
// Aplica las mismas cabeceras que Netlify (public/_headers).
const reglas = []; 
for (const l of (await readFile(join(raiz, 'public/_headers'), 'utf8')).split('\n')) {
  if (/^\//.test(l)) reglas.push([new RegExp('^' + l.trim().replaceAll('*', '.*') + '$'), []]);
  else if (/^\s+\S/.test(l)) { const i = l.indexOf(':'); reglas.at(-1)[1].push([l.slice(0, i).trim(), l.slice(i + 1).trim()]); }
}
const puerto = Number(process.env.PORT || 4321);
createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname.startsWith('/api/')) {
    const trozos = []; for await (const t of req) trozos.push(t);
    const r = await manejar(new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(trozos) }), { ip: req.socket.remoteAddress });
    res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(await r.text());
  }
  const cab = Object.fromEntries(reglas.filter(([re]) => re.test(url.pathname)).flatMap(([, c]) => c));
  let ruta = join(raiz, 'dist', normalize(decodeURIComponent(url.pathname)));
  if (!ruta.startsWith(join(raiz, 'dist'))) { res.writeHead(403); return res.end(); }
  if (!extname(ruta)) {
    if (!url.pathname.endsWith('/')) { res.writeHead(301, { location: `${url.pathname}/${url.search}` }); return res.end(); }
    ruta = join(ruta, 'index.html');
  }
  try {
    const b = await readFile(ruta); const r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    if (r && Number(r[1]) < b.length) { const i = Number(r[1]), f = Math.min(b.length - 1, r[2] ? Number(r[2]) : b.length - 1); res.writeHead(206, { ...cab, 'content-type': TIPOS[extname(ruta)] ?? 'application/octet-stream', 'accept-ranges': 'bytes', 'content-range': `bytes ${i}-${f}/${b.length}` }); return res.end(b.subarray(i, f + 1)); }
    res.writeHead(200, { ...cab, 'content-type': TIPOS[extname(ruta)] ?? 'application/octet-stream' }); res.end(b);
  } catch { res.writeHead(404, { ...cab, 'content-type': TIPOS['.html'] }); res.end(await readFile(join(raiz, url.pathname.startsWith('/en/') ? 'dist/en/404.html' : 'dist/404.html')).catch(() => '404')); }
}).listen(puerto, '127.0.0.1', () => console.log(`BioShuar local: http://localhost:${puerto}`));
