// Servidor local (Node 24): base SQLite en un archivo y sitio estático de public/.
// La lógica de la clínica está en core.js y es la misma que corre en Cloudflare.
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { createClinic, errorResponse, parseJson } from './core.js';
import { sqlTransaction } from './team-seed.js';

const PORT = Number(process.env.PORT || 3000);
// En local escucha solo en este equipo; al publicarla se usa HOST=0.0.0.0.
const HOST = process.env.HOST || '127.0.0.1';
// Detrás de un proxy la IP real del visitante llega en X-Forwarded-For.
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const clientIp = (req) => (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress;

mkdirSync('data', { recursive: true });
const db = new DatabaseSync(process.env.DB_PATH || 'data/alteviora.sqlite');
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
const clinic = createClinic({
  db,
  transaction: sqlTransaction(db),
  crypto: { randomBytes, scryptSync, timingSafeEqual },
  adminPassword: process.env.ADMIN_PASSWORD || undefined,
});

async function readBody(req) {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 20000) break;
  }
  return parseJson(text);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Cache-Control', 'no-cache');
  const json = ({ status, data, headers = {} }) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
    res.end(JSON.stringify(data));
  };
  try {
    if (path.startsWith('/api/')) {
      return json(await clinic.handleApi({
        method: req.method,
        path,
        searchParams: url.searchParams,
        origin: req.headers.origin,
        host: req.headers.host,
        cookie: req.headers.cookie,
        ip: clientIp(req),
        readJson: () => readBody(req),
      }));
    }
    const target = path === '/admin' || path === '/admin/' ? 'admin.html' : path === '/' ? 'index.html' : decodeURIComponent(path).replace(/^\//, '');
    const file = resolve('public', target);
    if (!file.startsWith(resolve('public') + sep) || !existsSync(file)) {
      res.writeHead(404);
      return res.end('Página no encontrada');
    }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(readFileSync(file));
  } catch (e) {
    json(errorResponse(e));
  }
});
server.listen(PORT, HOST, () => console.log(`Policlínico Alteviora · http://localhost:${PORT}`));
