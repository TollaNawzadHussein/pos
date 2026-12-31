import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { lineTotal } from '../src/domain/pricing.js';
import { modifiers } from '../src/db/seed.js';
import { auth, AuthConfig, Fail, sameKey, sessionUser } from './auth.js';

export interface Config extends AuthConfig { publicUrl(r: IncomingMessage): string; posOrigin(r: IncomingMessage): boolean; kdsKey?: string; staffKey?: string; kdsVenue?: string }

/** Only these fields ever reach a kitchen tablet. */
const forKitchen = (list: any) => (Array.isArray(list) ? list : []).map((k: any) => ({ key: String(k.key), table: String(k.table), sentAt: String(k.sentAt), stage: String(k.stage),
  lines: (k.lines ?? []).map((l: any) => ({ id: String(l.id), qty: Number(l.qty), name: String(l.name), extra: String(l.extra ?? ''), voided: !!l.voided })) }));
async function body(req: any, max: number): Promise<any> {
  let text = req.body; // some hosts read the stream first
  if (text === undefined) { const chunks: Buffer[] = []; let n = 0;
    for await (const c of req) { n += c.length; if (n > max) throw new Fail(413, 'tooLarge'); chunks.push(c); }
    text = Buffer.concat(chunks).toString(); }
  if (Buffer.isBuffer(text)) text = text.toString();
  try { return typeof text === 'string' ? JSON.parse(text || '{}') : text; } catch { throw new Fail(400, 'badData'); }
}
function lines(menu: any[], input: any) {
  if (!Array.isArray(input) || !input.length || input.length > 20) throw new Fail(400, 'badData');
  return input.map((l: any) => {
    const item = menu.find(m => m.id === l?.itemId);
    if (!item || !item.inStock) throw new Fail(409, 'soldOut');
    if (!Number.isInteger(l.qty) || l.qty < 1 || l.qty > 10) throw new Fail(400, 'badData');
    const mods = modifiers.filter(m => Array.isArray(l.mods) && l.mods.includes(m.id));
    const note = typeof l.note === 'string' ? l.note.trim().slice(0, 80) || undefined : undefined;
    return { itemId: item.id, qty: l.qty as number, mods: mods.map(m => m.id), note,
      total: lineTotal({ unitPrice: item.price, qty: l.qty, modifiers: mods } as any) };
  });
}

export async function handle(req: IncomingMessage, res: ServerResponse, cfg: Config) {
  const reply = (code: number, data: unknown, cookie?: string) => {
    if (cookie) res.setHeader('set-cookie', cookie);
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    res.end(JSON.stringify(data));
  };
  try {
    const url = new URL(req.url ?? '/', 'http://x'), rest = url.searchParams.get('path');
    const path = rest ? `/api/${rest}` : url.pathname, { store } = cfg;
    if (req.method !== 'POST') throw new Fail(404, 'notFound');

    if (path.startsWith('/api/auth/')) {
      if (!cfg.posOrigin(req)) throw new Fail(403, 'forbidden');
      const out = await auth(cfg, req, path.slice('/api/auth/'.length), await body(req, 5_000));
      return reply(out.status, out.data, out.cookie);
    }

    if (path.startsWith('/api/staff/')) {
      // a signed-in session, on the one browser registered as the cashier
      if (!cfg.posOrigin(req)) throw new Fail(403, 'forbidden');
      if (!(await sessionUser(cfg, req))) throw new Fail(401, 'signIn');
      if ((await store.get(`${cfg.venue}:device`)) !== req.headers['x-device']) throw new Fail(409, 'notCashier');
      const b = await body(req, 4_000_000);
      if (path === '/api/staff/publish') {
        await store.setSnap({ menu: b.menu, categories: b.categories, tables: b.tables, tokens: b.tokens, venueId: b.venueId, look: b.look });
        // requests made with an old table code are dropped here, so polling needs one read only
        await store.drop((await store.queue()).filter(q => q.kind !== 'stage' && b.tokens?.[q.tableId] !== q.token).map(q => q.id));
        return reply(200, { ok: true });
      }
      if (path === '/api/staff/kds') { await store.set(`kds:${b.venueId ?? 'main'}`, { at: Date.now(), tickets: forKitchen(b.tickets) }); return reply(200, { ok: true }); }
      if (path === '/api/staff/audit') { for (const e of (b.entries ?? []).slice(0, 200)) if (typeof e?.id === 'string') await store.addAudit(e); return reply(200, { ok: true }); }
      if (path === '/api/staff/audit-list') return reply(200, { entries: await store.audit() });
      if (path === '/api/staff/poll') {
        const all = await store.queue(), gone = all.filter(q => b.handled?.includes(q.id));
        await store.drop(gone.map(q => q.id));
        return reply(200, { queue: all.filter(q => !gone.includes(q)), url: cfg.publicUrl(req) });
      }
      throw new Fail(404, 'notFound');
    }

    if (path.startsWith('/api/kds/')) {
      const key = cfg.kdsKey ?? '', given = String(req.headers['x-kds-key'] ?? ''), who = `kbad:${cfg.ip(req)}`;
      if (key.length < 16 || key === cfg.staffKey) throw new Fail(503, 'notConfigured');
      if (!given) throw new Fail(401, 'keyMissing');
      if ((await store.count(who)) >= 20) throw new Fail(429, 'slowDown');
      if (!sameKey(given, key)) { await store.hit(who, 600); throw new Fail(401, 'keyInvalid'); }
      const b = await body(req, 5_000), venue = cfg.kdsVenue || 'main', k = await store.get(`kds:${venue}`);
      if (path === '/api/kds/poll') return reply(200, { tickets: k?.tickets ?? [], age: k ? Date.now() - k.at : 1e9 });
      // the only write: move a line on this venue's current tickets to its next stage
      const known = new Set((k?.tickets ?? []).flatMap((x: any) => x.lines.map((l: any) => l.id)));
      if (path !== '/api/kds/advance' || !['preparingAt', 'readyAt', 'servedAt'].includes(b.to) || !Array.isArray(b.ids) || !b.ids.length || !b.ids.every((i: any) => known.has(i))) throw new Fail(400, 'badData');
      await store.push({ id: randomUUID(), kind: 'stage', ids: b.ids, to: b.to, at: new Date().toISOString() } as any);
      return reply(200, { ok: true });
    }
    if (!path.startsWith('/api/guest/')) throw new Fail(404, 'notFound');
    const b = await body(req, 10_000), ip = cfg.ip(req);
    if ((await store.count(`bad:${ip}`)) >= 100 || (await store.count(`bad:${ip}:${b.table}`)) >= 10) throw new Fail(429, 'slowDown');
    const snap = await store.snap();
    if (!snap) throw new Fail(503, 'notReady');
    if (b.venue && b.venue !== snap.venueId) throw new Fail(404, 'noTable');
    // accept a table id, its printed number, or the code alone
    const asked = b.table;
    const list: { id: string; label: string }[] = snap.tables ?? [];
    const table: string | undefined = b.table ? (list.find(t => t.id === b.table) ?? list.find(t => t.label === String(b.table)))?.id
      : Object.keys(snap.tokens).find(k => snap.tokens[k] === b.token);
    const token = table && Object.hasOwn(snap.tokens, table) ? snap.tokens[table] : undefined;
    if (!token || b.token !== token) { await store.hit(`bad:${ip}`, 600); await store.hit(`bad:${ip}:${asked}`, 600); throw new Fail(401, 'badCode'); }

    if (path === '/api/guest/menu') return reply(200, { menu: snap.menu, categories: snap.categories, modifiers, look: snap.look,
      table: list.find(t => t.id === table)?.label });
    if (path === '/api/guest/quote') return reply(200, { total: lines(snap.menu, b.lines).reduce((a, l) => a + l.total, 0) });
    const kind = path === '/api/guest/call' ? 'call' : path === '/api/guest/order' ? 'order' : null;
    if (!kind) throw new Fail(404, 'notFound');
    const clean = kind === 'order' ? lines(snap.menu, b.lines).map(({ total: _, ...l }) => l) : [];
    const queue = await store.queue(), waiting = queue.filter(q => q.tableId === table && q.kind === kind).length;
    if (waiting >= (kind === 'call' ? 1 : 5) || queue.length >= 100) throw new Fail(429, 'slowDown');
    if ((await store.hit(`${kind}:${table}:${token}`, kind === 'call' ? 60 : 30)) > 1 || (await store.hit(`ip:${ip}`, 600)) > 150) throw new Fail(429, 'slowDown');
    await store.push({ id: randomUUID(), kind, tableId: table, token, lines: clean, at: new Date().toISOString() } as any);
    return reply(200, { ok: true });
  } catch (e) {
    // anything unexpected, such as Redis being down, fails closed
    reply(e instanceof Fail ? e.code : 503, { error: e instanceof Fail ? e.message : 'storeDown' });
  }
}
