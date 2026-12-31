import { zones } from '../db/seed';
import { totals } from '../domain/pricing';
import type { Lang, Order } from '../domain/types';
import { csv } from './manage';
import type { State } from './orders';

export const tableOf = (s: State, id?: string | null) => s.tables.find(t => t.id === id);
export type Stage = 'new' | 'preparing' | 'ready';

/** Kitchen view model. It carries no price fields at all. */
export function tickets(s: State, lang: Lang) {
  const out = new Map<string, { key: string; orderId: string; table: string; zone: string; station: string; sentAt: string; stage: Stage;
    lines: { id: string; qty: number; name: string; extra: string; voided: boolean }[]; ready: string[] }>();
  for (const o of s.orders) for (const i of o.items) {
    if (!i.sentAt || i.servedAt) continue;
    const t = tableOf(s, o.tableId ?? o.fromTableId), key = `${o.tableId ?? o.fromTableId}|${i.station}|${i.sentAt}`;
    const g = out.get(key) ?? { key, orderId: o.id, table: t?.label ?? '-', zone: zones.find(z => z.id === t?.zoneId)?.name[lang] ?? '',
      station: i.station, sentAt: i.sentAt, stage: 'ready' as Stage, lines: [], ready: [] };
    g.lines.push({ id: i.id, qty: i.qty, name: i.name[lang], voided: !!i.voidedAt,
      extra: [...i.modifiers.map(m => m.name[lang]), i.note].filter(Boolean).join(' + ') });
    if (!i.voidedAt && !i.readyAt) g.stage = i.preparingAt && g.stage !== 'new' ? 'preparing' : 'new';
    out.set(key, g);
  }
  return [...out.values()].sort((a, b) => a.sentAt.localeCompare(b.sentAt));
}
export type Ticket = ReturnType<typeof tickets>[number];

export function advance(s: State, ids: string[], to: 'preparingAt' | 'readyAt' | 'servedAt'): State {
  const at = new Date().toISOString();
  return { ...s, orders: s.orders.map(o => ({ ...o, items: o.items.map(i => (ids.includes(i.id) && !i[to] ? { ...i, [to]: at } : i)) })) };
}
export const readyCount = (o?: Order) => o?.items.filter(i => i.readyAt && !i.servedAt && !i.voidedAt).length ?? 0;

export function receipt(s: State, orderId: string, paymentId?: string) {
  const o = s.orders.find(x => x.id === orderId)!;
  const pays = s.payments.filter(p => p.orderId === orderId);
  const payment = pays.find(p => p.id === paymentId);
  const upto = payment ? pays.slice(0, pays.indexOf(payment) + 1) : pays;
  const t = totals(o);
  return { order: o, table: tableOf(s, o.tableId ?? o.fromTableId)?.label, items: o.items.filter(i => !i.voidedAt), ...t,
    payment, isShare: !!payment && payment.amount < t.total, left: Math.max(t.total - upto.reduce((a, p) => a + p.amount, 0), 0) };
}

export const salesCsv = (s: State) => csv([['time', 'order', 'table', 'method', 'amount_iqd', 'shift'],
  ...s.payments.map(p => { const o = s.orders.find(x => x.id === p.orderId);
    return [p.at, p.orderId, tableOf(s, o?.tableId ?? o?.fromTableId)?.label, p.method, p.amount, p.shiftId]; })]);

const VERSION = 4;
const LISTS = ['orders', 'payments', 'audit', 'shifts', 'expenses', 'menu', 'categories'] as const;
export const backup = (s: State) => JSON.stringify({ app: 'cafe-pos', version: VERSION, exportedAt: new Date().toISOString(), data: { ...s, staff: undefined } });

export function parseBackup(text: string): State {
  const bad = (why: string): never => { throw new Error(why); };
  let f: any;
  try { f = JSON.parse(text); } catch { bad('badFile'); }
  if (f?.app !== 'cafe-pos') bad('badFile');
  if (f.version !== VERSION) bad('badVersion');
  const d = f.data;
  const int = (n: unknown) => Number.isInteger(n) && (n as number) >= 0;
  const image = (v: unknown) => v === undefined || (typeof v === 'string' && v.startsWith('data:image/'));
  if (!LISTS.every(k => Array.isArray(d?.[k]) && d[k].every((x: any) => typeof x?.id === 'string')
    && new Set(d[k].map((x: any) => x.id)).size === d[k].length)) bad('badData');
  const ids = new Set(d.orders.map((o: any) => o.id));
  const open = d.orders.filter((o: any) => o.status === 'open').map((o: any) => o.tableId);
  const ok = d.orders.every((o: any) => Array.isArray(o.items) && o.items.every((i: any) => int(i.unitPrice) && int(i.qty) && i.name && Array.isArray(i.modifiers)))
    && d.payments.every((p: any) => int(p.amount) && ids.has(p.orderId) && ['cash', 'card'].includes(p.method))
    && d.expenses.every((e: any) => int(e.amount) && image(e.receipt))
    && d.menu.every((m: any) => int(m.price) && m.name && image(m.image))
    && d.categories.every((c: any) => c.name) && image(d.settings?.qr) && image(d.settings?.logo) && image(d.settings?.look?.image)
    && (d.tables === undefined || (Array.isArray(d.tables) && d.tables.every((x: any) => typeof x?.id === 'string' && typeof x.label === 'string')))
    && new Set(open).size === open.length && d.shifts.filter((x: any) => !x.closedAt).length <= 1;
  return ok ? d : bad('badData');
}
export const counts = (s: State) => LISTS.map(k => [k, s[k].length] as const);

/** Replaces the data but never drops audit entries already on this device. */
export function restore(now: State, incoming: State, staffId: string): State {
  if (incoming.venueId && incoming.venueId !== now.venueId) throw new Error('otherVenue');
  const have = new Set(now.audit.map(a => a.id));
  return { ...incoming, staff: now.staff, tables: incoming.tables ?? now.tables, venueId: now.venueId, rev: (now.rev ?? 0) + 1, backupRev: now.rev ?? 0, audit: [...now.audit, ...incoming.audit.filter(a => !have.has(a.id)),
    { id: `restore-${Date.now()}`, at: new Date().toISOString(), staffId, action: 'restore backup' }] };
}
