import type { IncomingMessage } from 'node:http';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { hashPin } from '../src/db/seed.js';
import { createOwner, preparePin, saveStaff } from '../src/services/staff.js';
import type { Staff } from '../src/domain/types.js';
import type { Store } from './store.js';

export interface AuthConfig { store: Store; venue: string; secret: string; setupKey?: string; allowReset?: boolean; ip(r: IncomingMessage): string }
export class Fail extends Error { constructor(public code: number, msg: string) { super(msg); } }
export const sameKey = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
type Out = { status: number; data: unknown; cookie?: string };

const keys = (v: string) => ({ owner: `${v}:owner`, users: `${v}:users`, device: `${v}:device` });
/** The owner key is the "initialized" marker. It is written once, with SET NX. */
async function users(cfg: AuthConfig): Promise<Staff[]> {
  const k = keys(cfg.venue), owner: Staff | null = await cfg.store.get(k.owner);
  if (!owner) return [];
  const all = new Map([[owner.id, owner]]);
  for (const u of (await cfg.store.hvals(k.users)) as Staff[]) all.set(u.id, u);
  return [...all.values()];
}
const publicUsers = (list: Staff[]) => list.map(u => ({ ...u, pinHash: '', pinSalt: '' }));

const sign = (cfg: AuthConfig, text: string) => createHmac('sha256', cfg.secret).update(text).digest('base64url');
function cookie(cfg: AuthConfig, req: IncomingMessage, user?: Staff) {
  const body = user ? Buffer.from(JSON.stringify({ u: user.id, v: cfg.venue, p: user.pinHash.slice(0, 16), e: Date.now() + 12 * 3600_000 })).toString('base64url') : '';
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  return `pos_session=${user ? `${body}.${sign(cfg, body)}` : ''}; Path=/api; HttpOnly; SameSite=Lax${secure}; Max-Age=${user ? 43200 : 0}`;
}
/** A session ends when it expires, the user is deactivated or the PIN changes. */
export async function sessionUser(cfg: AuthConfig, req: IncomingMessage): Promise<Staff | undefined> {
  const [body, mac] = (/(?:^|;\s*)pos_session=([^;]+)/.exec(req.headers.cookie ?? '')?.[1] ?? '').split('.');
  if (!body || !mac || !sameKey(mac, sign(cfg, body))) return undefined;
  const s = JSON.parse(Buffer.from(body, 'base64url').toString());
  if (s.v !== cfg.venue || s.e < Date.now()) return undefined;
  return (await users(cfg)).find(u => u.id === s.u && u.active && u.pinHash.startsWith(s.p));
}

async function guard(cfg: AuthConfig, name: string) {
  if ((await cfg.store.count(name)) >= 5) throw new Fail(429, 'locked');
}
async function byPin(cfg: AuthConfig, req: IncomingMessage, pin: unknown) {
  const name = `${cfg.venue}:pinfail:${cfg.ip(req)}`;
  await guard(cfg, name);
  if (typeof pin === 'string' && /^\d{6}$/.test(pin)) for (const u of await users(cfg))
    if (u.active && sameKey(await hashPin(pin, u.pinSalt), u.pinHash)) { await cfg.store.del(name); return u; }
  await cfg.store.hit(name, 300);
  throw new Fail(401, 'wrongPin');
}
async function needSetupKey(cfg: AuthConfig, req: IncomingMessage, given: unknown) {
  if (!cfg.setupKey) return; // local server: these routes only answer on the POS computer itself
  const name = `${cfg.venue}:keyfail:${cfg.ip(req)}`;
  await guard(cfg, name);
  if (typeof given !== 'string' || !sameKey(given, cfg.setupKey)) { await cfg.store.hit(name, 300); throw new Fail(403, 'badSetupKey'); }
}
async function newOwner(name: unknown, pin: unknown) {
  try {
    const cred = await preparePin([], String(pin ?? ''));
    return createOwner({ staff: [], audit: [] } as never, String(name ?? '').slice(0, 40), cred).staff![0];
  } catch (e) { throw new Fail(400, (e as Error).message); }
}
/** What a signed-in browser may know: names and roles, never hashes. */
async function view(cfg: AuthConfig, me: Staff, device: unknown) {
  const primary = await cfg.store.get(keys(cfg.venue).device);
  return { initialized: true, venue: cfg.venue, me: me.id, users: publicUsers(await users(cfg)), primary: !!device && primary === device };
}

export async function auth(cfg: AuthConfig, req: IncomingMessage, route: string, b: any): Promise<Out> {
  const k = keys(cfg.venue);
  if (route === 'status') {
    const me = await sessionUser(cfg, req);
    const initialized = !!(await cfg.store.get(k.owner));
    return { status: 200, data: me ? await view(cfg, me, b.device) : { initialized, needsKey: !initialized && !!cfg.setupKey } };
  }
  if (route === 'setup') {
    if (await cfg.store.get(k.owner)) throw new Fail(409, 'alreadySetUp');
    await needSetupKey(cfg, req, b.setupKey);
    const owner = await newOwner(b.name, b.pin);
    // atomic: of any number of simultaneous requests, exactly one gets through
    if (!(await cfg.store.setNx(k.owner, owner))) throw new Fail(409, 'alreadySetUp');
    if (b.device) await cfg.store.set(k.device, String(b.device));
    return { status: 201, data: await view(cfg, owner, b.device), cookie: cookie(cfg, req, owner) };
  }
  if (route === 'recover') {
    if (!cfg.allowReset || !cfg.setupKey) throw new Fail(403, 'recoveryOff');
    await needSetupKey(cfg, req, b.setupKey);
    const list = await users(cfg), old = list.find(u => u.role === 'owner' && u.active) ?? list.find(u => u.role === 'owner');
    const fresh = await newOwner(b.name, b.pin), owner = old ? { ...fresh, id: old.id } : fresh;
    await cfg.store.set(k.owner, owner);
    await cfg.store.hset(k.users, owner.id, owner);
    return { status: 200, data: { ok: true } };
  }
  if (route === 'login') {
    const me = await byPin(cfg, req, b.pin);
    return { status: 200, data: await view(cfg, me, b.device), cookie: cookie(cfg, req, me) };
  }
  if (route === 'logout') return { status: 200, data: { ok: true }, cookie: cookie(cfg, req) };

  const me = await sessionUser(cfg, req);
  if (!me) throw new Fail(401, 'signIn');
  if (route === 'verify') { // manager approval at the cashier; does not change the session
    const u = await byPin(cfg, req, b.pin);
    return { status: 200, data: { id: u.id, role: u.role } };
  }
  if (route === 'claim') {
    if (me.role !== 'owner' && me.role !== 'manager') throw new Fail(403, 'needManager');
    await cfg.store.set(k.device, String(b.device ?? ''));
    return { status: 200, data: await view(cfg, me, b.device) };
  }
  if (route === 'user') {
    const list = await users(cfg), old = list.find(u => u.id === b.user?.id);
    if (!b.user || !['owner', 'manager', 'cashier', 'waiter', 'kitchen'].includes(b.user.role) || typeof b.user.id !== 'string') throw new Fail(400, 'badData');
    let next: Staff;
    try {
      const cred = b.pin ? await preparePin(list, String(b.pin), b.user.id) : { pinHash: old?.pinHash ?? '', pinSalt: old?.pinSalt ?? '' };
      next = { id: b.user.id.slice(0, 40), name: String(b.user.name ?? '').slice(0, 40), role: b.user.role, active: !!b.user.active, ...cred };
      saveStaff({ staff: list, audit: [] } as never, me, next); // same permission rules as before
    } catch (e) { throw new Fail(400, (e as Error).message); }
    await cfg.store.hset(k.users, next.id, next);
    return { status: 200, data: await view(cfg, me, b.device) };
  }
  throw new Fail(404, 'notFound');
}
