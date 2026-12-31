import { isBoss } from '../domain/types.js';
import type { Vault } from './vault.js';
import type { AuditEntry, DiningTable, Category, Expense, MenuItem, Modifier, Order, OrderItem, Payment, Shift, Staff } from '../domain/types.js';
import { lineTotal, totals } from '../domain/pricing.js';

export interface State { orders: Order[]; payments: Payment[]; audit: AuditEntry[]
  shifts: Shift[]; expenses: Expense[]; menu: MenuItem[]; categories: Category[]
  settings?: { name: string; note: string; qr?: string; branch?: string; address1?: string; address2?: string; phone?: string;
    template?: 'standard' | 'compact'; codeMode?: 'none' | 'code' | 'barcode' | 'qr'; logo?: string; taxOn?: boolean; taxBp?: number;
    look?: { image?: string; preset: number; dim: number; blur: number; card: number; accent: string } }; rev?: number; backupRev?: number
  qrTokens?: Record<string, string>; handled?: string[]
  tables: DiningTable[]; venueId?: string; vault?: Vault; vipMoved?: boolean; staff?: Staff[] }
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const now = () => new Date().toISOString();

export const openOrder = (s: State, tableId: string) => s.orders.find(o => o.tableId === tableId && o.status === 'open');
const need = (s: State, t: string) => { const o = openOrder(s, t); if (!o) throw new Error('noOrder'); return o; };
const put = (s: State, o: Order): State => ({ ...s, orders: [...s.orders.filter(x => x.id !== o.id), { ...o, version: o.version + 1 }] });
const log = (s: State, e: Omit<AuditEntry, 'id' | 'at'>): State => ({ ...s, audit: [...s.audit, { ...e, id: uid(), at: now() }] });
const blank = (tableId: string | null, staffId: string): Order => ({
  id: uid(), tableId, type: 'dine_in', status: 'open', items: [], taxBp: 0, openedAt: now(), openedBy: staffId, version: 0 });

export function addItem(s: State, tableId: string, m: MenuItem, staffId: string, mods: Modifier[] = [], note?: string): State {
  if (!m.inStock) throw new Error('soldOut');
  const o = openOrder(s, tableId) ?? { ...blank(tableId, staffId), taxBp: s.settings?.taxOn ? s.settings.taxBp ?? 0 : 0 };
  const key = (x: Modifier[]) => x.map(v => v.id).sort().join();
  const same = o.items.find(i => i.itemId === m.id && !i.sentAt && i.note === note && !i.voidedAt && key(i.modifiers) === key(mods));
  const items = same ? o.items.map(i => (i === same ? { ...i, qty: i.qty + 1 } : i))
    : [...o.items, { id: uid(), itemId: m.id, name: m.name, unitPrice: m.price, qty: 1, modifiers: mods, station: m.station, note }];
  return put(s, { ...o, items, billRequestedAt: undefined });
}

const editUnsent = (s: State, t: string, id: string, f: (i: OrderItem) => OrderItem | null): State => {
  const o = need(s, t);
  const items = o.items.flatMap(i => { if (i.id !== id || i.sentAt) return [i]; const r = f(i); return r ? [r] : []; });
  // an emptied order frees the table
  return put(s, { ...o, items, status: items.some(i => !i.voidedAt) ? 'open' : 'cancelled' });
};
export const changeQty = (s: State, t: string, id: string, d: number): State => {
  if (d < 0 && paidOn(s, need(s, t).id) > 0) throw new Error('paidLock');
  return editUnsent(s, t, id, i => (i.qty + d > 0 ? { ...i, qty: i.qty + d } : null));
};
export const setNote = (s: State, t: string, id: string, note: string) => editUnsent(s, t, id, i => ({ ...i, note }));

export function send(s: State, t: string): State {
  const o = need(s, t);
  return put(s, { ...o, items: o.items.map(i => (i.sentAt ? i : { ...i, sentAt: now() })) });
}
export const requestBill = (s: State, t: string) => put(s, { ...need(s, t), billRequestedAt: now() });

export function voidItem(s: State, t: string, id: string, staffId: string, approver: Staff | undefined, reason: string): State {
  if (!isBoss(approver)) throw new Error('needManager');
  if (!reason.trim()) throw new Error('needReason');
  const o = need(s, t);
  if (paidOn(s, o.id) > 0) throw new Error('paidLock');
  const item = o.items.find(i => i.id === id && i.sentAt && !i.voidedAt);
  if (!item) throw new Error('noItem');
  const items = o.items.map(i => (i === item ? { ...i, voidedAt: now() } : i));
  const next = put(s, { ...o, items, status: items.some(i => !i.voidedAt) ? 'open' : 'cancelled' });
  return log(next, { staffId, approvedBy: approver.id, action: 'void', tableId: t, orderId: o.id,
    itemName: `${item.qty}× ${item.name.ckb}`, reason: reason.trim() });
}

export function transfer(s: State, from: string, to: string, staffId: string): State {
  if (openOrder(s, to)) throw new Error('busy');
  const o = need(s, from);
  return log(put(s, { ...o, tableId: to }), { staffId, action: `transfer ${from}>${to}`, orderId: o.id });
}
export function merge(s: State, from: string, into: string, staffId: string): State {
  if (from === into) throw new Error('same');
  const a = need(s, from), b = need(s, into);
  if (paidOn(s, a.id) > 0) throw new Error('paidLock');
  const next = put(put(s, { ...b, items: [...b.items, ...a.items], billRequestedAt: undefined }), { ...a, items: [], status: 'merged' });
  return log(next, { staffId, action: `merge ${from}>${into}`, orderId: b.id });
}

export type Method = 'cash' | 'card';
const pay = (orderId: string, shiftId: string, method: Method, amount: number): Payment =>
  ({ id: uid(), orderId, shiftId, method, amount, at: now() });
export const paidOn = (s: State, orderId: string) => s.payments.filter(p => p.orderId === orderId).reduce((a, p) => a + p.amount, 0);
export const due = (s: State, o: Order) => Math.max(totals(o).total - paidOn(s, o.id), 0);

/** Pays all or part of the balance; the order closes when nothing is left. */
export function settle(s: State, t: string, method: Method, shiftId: string, amount?: number): State {
  const o = need(s, t), left = due(s, o), a = Math.min(amount ?? left, left);
  if (!Number.isInteger(a) || a <= 0) throw new Error('nothingDue');
  const next = { ...s, payments: [...s.payments, pay(o.id, shiftId, method, a)] };
  return a === left ? put(next, { ...o, status: 'paid', closedAt: now() }) : next;
}

/** Moves the chosen lines to their own paid bill. */
export function paySelected(s: State, t: string, ids: string[], method: Method, shiftId: string, staffId: string): State {
  const o = need(s, t);
  if (paidOn(s, o.id) > 0) throw new Error('partPaid');
  const picked = o.items.filter(i => ids.includes(i.id) && !i.voidedAt);
  if (!picked.reduce((a, i) => a + lineTotal(i), 0)) throw new Error('nothingDue');
  if (picked.some(i => !i.sentAt)) throw new Error('sendFirst');
  const rest = o.items.filter(i => !picked.includes(i));
  if (!rest.some(i => !i.voidedAt)) return settle(s, t, method, shiftId);
  const part: Order = { ...blank(null, staffId), fromTableId: t, items: picked, taxBp: o.taxBp, status: 'paid', closedAt: now() };
  return put(put({ ...s, payments: [...s.payments, pay(part.id, shiftId, method, totals(part).total)] }, part), { ...o, items: rest });
}
