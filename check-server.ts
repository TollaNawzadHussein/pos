import { createServer } from 'node:http';
const listen = (s: ReturnType<typeof createServer>, p: number) => new Promise<void>(ok => s.listen(p, ok));
const redis = new Map<string, any>();
const fake = createServer(async (req, res) => {
  let raw = ''; for await (const c of req) raw += c;
  const [op, k, ...a] = JSON.parse(raw); const h: Map<string, string> = redis.get(k) instanceof Map ? redis.get(k) : new Map();
  let out: any = 'OK';
  if (op === 'GET') out = redis.get(k) ?? null; else if (op === 'SET') { if (!a.includes('NX') || !redis.has(k)) redis.set(k, a[0]); }
  else if (op === 'HSETNX') { if (!h.has(a[0])) h.set(a[0], a[1]); redis.set(k, h); }
  else if (op === 'INCR') { out = Number(redis.get(k) ?? 0) + 1; redis.set(k, out); }
  else if (op === 'HSET') { h.set(a[0], a[1]); redis.set(k, h); } else if (op === 'HDEL') a.forEach((x: string) => h.delete(x)); else if (op === 'HVALS') out = [...h.values()];
  res.end(JSON.stringify({ result: out }));
});
const must = (c: unknown, m: string) => { if (!c) throw new Error(m); };

async function flow(base: string, staff: Record<string, string>) {
  const kds = { 'x-kds-key': 'd'.repeat(20) };
  const post = async (p: string, b: object, h: Record<string, string> = {}) => {
    const r = await fetch(base + p, { method: 'POST', headers: h, body: JSON.stringify(b) }); return { code: r.status, body: await r.json() as any }; };
  const snap = { venueId: 'main', tables: [{ id: 't1', label: '1' }], menu: [{ id: 'latte', price: 4000, inStock: true }], categories: [], tokens: { t1: '123456' } };
  const g = { table: '1', token: '123456', lines: [{ itemId: 'latte', qty: 2, mods: [], price: 1 }] };
  must((await post('/api/staff/publish', snap)).code === 403, 'staff locked');
  must((await post('/api/staff/publish', snap, staff)).code === 200, 'publish');
  must((await post('/api/guest/menu', { ...g, token: '000000' })).code === 401, 'bad code');
  must((await post('/api/guest/quote', g)).body.total === 8000, 'server price');
  must((await post('/api/guest/order', { ...g, total: 1, lines: [{ ...g.lines[0], price: 1, unitPrice: 1, total: 1 }] })).code === 200, 'order');
  must(!/"(price|unitPrice|total)"/.test(JSON.stringify((await post('/api/staff/poll', {}, staff)).body)), 'tampered totals are not stored');
  must((await post('/api/guest/order', g)).code === 429, 'cooldown');
  must((await post('/api/staff/poll', {}, staff)).body.queue.length === 1, 'reaches staff');
  await post('/api/staff/publish', { ...snap, tokens: { t1: '999999' } }, staff);
  must((await post('/api/staff/poll', {}, staff)).body.queue.length === 0 && (await post('/api/guest/menu', g)).code === 401, 'rotation');
  await post('/api/staff/kds', { venueId: 'main', tickets: [{ key: 'a', price: 5, lines: [{ id: 'x', qty: 1, name: 'n', price: 4000 }] }] }, staff);
  must((await post('/api/kds/poll', {}, staff)).body.error === 'keyMissing', 'staff key does not open kds');
  must((await post('/api/kds/poll', {}, { 'x-kds-key': 'wrong'.repeat(5) })).body.error === 'keyInvalid', 'wrong kds key');
  must(!/price|4000/.test(JSON.stringify((await post('/api/kds/poll', {}, kds)).body)), 'server strips prices');
  must((await post('/api/kds/advance', { ids: ['other'], to: 'readyAt' }, kds)).code === 400, 'unknown ticket line');
  await post('/api/staff/publish', snap, staff);
  must((await post('/api/kds/poll', {}, kds)).body.tickets.length === 1, 'kds reads');
  must((await post('/api/staff/publish', snap, kds)).code === 403, 'kds cannot publish');
  must((await post('/api/kds/advance', { ids: ['x'], to: 'readyAt' }, kds)).code === 200, 'kds advance');
  const q = (await post('/api/staff/poll', {}, staff)).body.queue;
  must(q.length === 1 && q[0].kind === 'stage', 'stage reaches POS');
  must((await post('/api/staff/poll', { handled: [q[0].id] }, staff)).body.queue.length === 0, 'stage acknowledged once');
  await post('/api/staff/audit', { entries: [{ id: 'a1', action: 'void' }] }, staff);
  await post('/api/staff/audit', { entries: [{ id: 'a1', action: 'changed' }] }, staff);
  must((await post('/api/staff/audit-list', {}, staff)).body.entries[0].action === 'void', 'audit cannot be overwritten');
}
(async () => {
  const { rmSync } = await import('node:fs'); rmSync('/tmp/qr-test.json', { force: true });
  process.env.KDS_KEY = 'd'.repeat(20); process.env.PORT = '8765'; process.env.QR_DATA = '/tmp/qr-test.json';
  const { server } = await import('./server/server');
  await flow('http://localhost:8765', { 'x-pos': '1' });
  await listen(fake, 8766);
  const key = 'k'.repeat(32);
  Object.assign(process.env, { KV_REST_API_URL: 'http://localhost:8766', KV_REST_API_TOKEN: 'test', STAFF_KEY: key });
  const { default: handler } = await import('./api/index');
  const cloud = createServer((q, r) => void handler(q, r)); await listen(cloud, 8767);
  await flow('http://localhost:8767', { 'x-staff-key': key });
  process.env.KDS_KEY = 'short';
  const r = await fetch('http://localhost:8767/api/kds/poll', { method: 'POST', headers: { 'x-kds-key': 'short' } });
  must(r.status === 503, 'short key refused');
  if ((await fetch('http://localhost:8765/menu')).status !== 200) throw new Error('menu route');
  console.log('server checks passed (local and cloud handlers)'); process.exit(server && 0);
})().catch(e => { console.error(e.message); process.exit(1); });
