import { existsSync, readFileSync, writeFileSync } from 'node:fs';
export interface Store {
  snap(): Promise<any>; setSnap(v: unknown): Promise<void>;
  queue(): Promise<any[]>; push(r: { id: string }): Promise<void>; drop(ids: string[]): Promise<void>;
  get(key: string): Promise<any>; set(key: string, v: unknown): Promise<void>;
  addAudit(e: { id: string }): Promise<void>; audit(): Promise<any[]>;
  setNx(key: string, v: unknown): Promise<boolean>; del(key: string): Promise<void>;
  hset(key: string, field: string, v: unknown): Promise<void>; hvals(key: string): Promise<any[]>;
  hit(key: string, seconds: number): Promise<number>; count(key: string): Promise<number>;
}
/** Local café server: memory, saved to one JSON file. */
export function fileStore(file: string): Store {
  const db: { snap: any; queue: any[]; kv: Record<string, any>; log: Record<string, any> } = { snap: null, queue: [], kv: {}, log: {}, ...(existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}) };
  const hits = new Map<string, { n: number; until: number }>();
  const save = () => writeFileSync(file, JSON.stringify(db));
  const live = (k: string) => { const h = hits.get(k); return h && h.until > Date.now() ? h : undefined; };
  return {
    snap: async () => db.snap, setSnap: async v => { db.snap = v; save(); },
    queue: async () => db.queue, push: async r => { db.queue.push(r); save(); },
    drop: async ids => { db.queue = db.queue.filter(r => !ids.includes(r.id)); save(); },
    get: async k => db.kv[k] ?? null, set: async (k, v) => { db.kv[k] = v; save(); },
    addAudit: async e => { if (!db.log[e.id]) { db.log[e.id] = e; save(); } }, audit: async () => Object.values(db.log),
    setNx: async (k, v) => { if (db.kv[k] != null) return false; db.kv[k] = v; save(); return true; },
    del: async k => { hits.delete(k); },
    hset: async (k, f, v) => { db.kv[k] = { ...db.kv[k], [f]: v }; save(); },
    hvals: async k => Object.values(db.kv[k] ?? {}),
    hit: async (k, s) => { const h = live(k) ?? { n: 0, until: Date.now() + s * 1000 }; h.n++; hits.set(k, h); return h.n; },
    count: async k => live(k)?.n ?? 0,
  };
}
/** Serverless: Redis over REST (Upstash / Vercel KV), shared by every function instance. */
export function redisStore(url: string, token: string): Store {
  async function cmd(...args: (string | number)[]) {
    const r = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(args) });
    if (!r.ok) throw new Error('store');
    const j = (await r.json()) as { result?: any; error?: string };
    if (j.error || !('result' in j)) throw new Error('store');
    return j.result;
  }
  return {
    snap: async () => JSON.parse((await cmd('GET', 'pos:snap')) ?? 'null'),
    setSnap: async v => { await cmd('SET', 'pos:snap', JSON.stringify(v)); },
    queue: async () => ((await cmd('HVALS', 'pos:queue')) as string[]).map(x => JSON.parse(x)).sort((a, b) => a.at.localeCompare(b.at)),
    push: async r => { await cmd('HSET', 'pos:queue', r.id, JSON.stringify(r)); },
    drop: async ids => { if (ids.length) await cmd('HDEL', 'pos:queue', ...ids); },
    setNx: async (k, v) => (await cmd('SET', `pos:${k}`, JSON.stringify(v), 'NX')) === 'OK',
    del: async k => { await cmd('DEL', `pos:${k}`); },
    hset: async (k, f, v) => { await cmd('HSET', `pos:${k}`, f, JSON.stringify(v)); },
    hvals: async k => ((await cmd('HVALS', `pos:${k}`)) as string[]).map(x => JSON.parse(x)),
    // the expiry is set together with the key, so a counter can never live forever
    hit: async (k, s) => { await cmd('SET', `pos:${k}`, 0, 'EX', s, 'NX'); return cmd('INCR', `pos:${k}`); },
    get: async k => JSON.parse((await cmd('GET', `pos:${k}`)) ?? 'null'),
    set: async (k, v) => { await cmd('SET', `pos:${k}`, JSON.stringify(v)); },
    addAudit: async e => { await cmd('HSETNX', 'pos:audit', e.id, JSON.stringify(e)); },
    audit: async () => ((await cmd('HVALS', 'pos:audit')) as string[]).map(x => JSON.parse(x)),
    count: async k => Number((await cmd('GET', `pos:${k}`)) ?? 0),
  };
}
