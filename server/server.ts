import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { handle } from './core';
import { fileStore } from './store';

const PORT = Number(process.env.PORT ?? 8080);
const lanUrl = () => `http://${Object.values(networkInterfaces()).flat().find(i => i?.family === 'IPv4' && !i.internal)?.address ?? 'localhost'}:${PORT}`;
const isLocal = (ip = '', host = '') => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip) && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
const store = fileStore(process.env.QR_DATA ?? 'qr-data.json');

export const server = createServer((req, res) => {
  const path = new URL(req.url ?? '/', 'http://x').pathname;
  if (path.startsWith('/api/')) return void handle(req, res, { store, publicUrl: lanUrl, ip: r => r.socket.remoteAddress ?? '',
    kdsKey: process.env.KDS_KEY, staffKey: process.env.STAFF_KEY, kdsVenue: process.env.KDS_VENUE,
    isStaff: r => isLocal(r.socket.remoteAddress, r.headers.host) && r.headers['x-pos'] === '1' });
  const file = path === '/kds' ? 'kds.html' : /^\/(menu|t(\/\d{6})?|qr\/[\w-]+\/[\w-]+)$/.test(path) ? 'guest.html'
    : path === '/' && isLocal(req.socket.remoteAddress, req.headers.host) ? 'index.html' : '';
  if (!file) { res.writeHead(404); return void res.end(); }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' });
  res.end(readFileSync(`dist/${file}`));
});
server.listen(PORT, () => console.log(`POS: http://localhost:${PORT}   Guests: ${lanUrl()}/t`));
