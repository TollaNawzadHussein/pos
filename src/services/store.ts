import { categories, menu, tables } from '../db/seed';
import type { State } from './orders';

type Venues = { current: string; all: { id: string; name: string }[] };
export function venues(): Venues {
  try { const v = JSON.parse(localStorage.getItem('cafe-venues') ?? 'null'); if (v) return v; } catch { /* default */ }
  return { current: 'main', all: [{ id: 'main', name: 'Main' }] };
}
// each venue has its own record; 'main' keeps the earlier key
const key = (id = venues().current) => (id === 'main' ? 'state' : `state:${id}`);
const req = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function db(mode: IDBTransactionMode) {
  const open = indexedDB.open('cafe-pos', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('kv');
  return (await req(open)).transaction('kv', mode, { durability: 'strict' }).objectStore('kv');
}
const empty = (): State => ({ orders: [], payments: [], audit: [], shifts: [], expenses: [], menu, categories, tables });
export async function load(): Promise<State> {
  const id = venues().current;
  const saved = await req((await db('readonly')).get(key(id)));
  const out: State = { ...empty(), shifts: [], expenses: [], menu, categories, tables, ...saved, venueId: id };
  // one-time: data saved before the VIP zone existed gets tables 19 and 20 moved into it
  if (saved && !out.vipMoved && !out.tables.some(t => t.zoneId === 'z-vip'))
    out.tables = out.tables.map(t => ((t.id === 't19' || t.id === 't20') && t.zoneId === 'z-out' ? { ...t, zoneId: 'z-vip' } : t));
  return { ...out, vipMoved: true };
}
export async function save(s: State) {
  const store = await db('readwrite');
  await new Promise<void>((ok, no) => {
    store.transaction.oncomplete = () => ok();
    store.transaction.onabort = () => no(store.transaction.error);
    store.put(s, key(s.venueId));
  });
}
export async function switchVenue(id: string, now: State) {
  await save(now);
  localStorage.setItem('cafe-venues', JSON.stringify({ ...venues(), current: id }));
  location.reload();
}
export async function addVenue(name: string, now: State) {
  const v = venues(), id = `v${Date.now().toString(36)}`;
  localStorage.setItem('cafe-venues', JSON.stringify({ ...v, all: [...v.all, { id, name }] }));
  await switchVenue(id, now);
}
