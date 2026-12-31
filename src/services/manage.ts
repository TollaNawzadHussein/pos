import { isBoss } from '../domain/types';
import type { Category, Expense, MenuItem, Shift, Staff } from '../domain/types';
import { paidOn, State, uid } from './orders';

export const localDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA');
const audit = (s: State, staffId: string, action: string): State =>
  ({ ...s, audit: [...s.audit, { id: uid(), at: new Date().toISOString(), staffId, action }] });
const upsert = <T extends { id: string }>(list: T[], x: T) =>
  list.some(v => v.id === x.id) ? list.map(v => (v.id === x.id ? x : v)) : [...list, x];
const money = (n: number) => { if (!Number.isInteger(n) || n < 0) throw new Error('badAmount'); };
const boss = (me: Staff) => { if (!isBoss(me) && me.role !== 'cashier') throw new Error('needManager'); };
const manager = (me: Staff) => { if (!isBoss(me)) throw new Error('needManager'); };

export const openShift = (s: State) => s.shifts.find(x => !x.closedAt);
export function startShift(s: State, me: Staff, openingCash: number): State {
  boss(me); money(openingCash);
  if (openShift(s)) throw new Error('shiftOpen');
  return { ...s, shifts: [...s.shifts, { id: uid(), openedBy: me.id, openedAt: new Date().toISOString(), openingCash }] };
}

export function zReport(s: State, shift: Shift) {
  const pays = s.payments.filter(p => p.shiftId === shift.id);
  const sum = (a: { amount: number }[]) => a.reduce((n, x) => n + x.amount, 0);
  const cash = sum(pays.filter(p => p.method === 'cash')), card = sum(pays.filter(p => p.method === 'card'));
  const exp = s.expenses.filter(e => e.shiftId === shift.id);
  const paidIds = new Set(pays.map(p => p.orderId));
  return {
    openingCash: shift.openingCash, cash, card,
    tickets: s.orders.filter(o => o.status === 'paid' && paidIds.has(o.id)).length,
    openTables: s.orders.filter(o => o.status === 'open').length,
    unpaid: s.orders.filter(o => o.status === 'open' && paidOn(s, o.id) > 0).length,
    expenses: sum(exp), drawerExpenses: sum(exp.filter(e => e.fromDrawer)),
    expected: shift.openingCash + cash - sum(exp.filter(e => e.fromDrawer)),
  };
}

export function closeShift(s: State, me: Staff, counted: number, acceptOpen: boolean): State {
  const sh = openShift(s);
  if (!sh) throw new Error('noShift');
  if (me.id !== sh.openedBy) manager(me);
  money(counted);
  const z = zReport(s, sh);
  if (z.openTables && !acceptOpen) throw new Error('openTables');
  const closed: Shift = { ...sh, closedAt: new Date().toISOString(), closedBy: me.id, countedCash: counted, report: z };
  return audit({ ...s, shifts: upsert(s.shifts, closed) }, me.id,
    `close shift, difference ${counted - z.expected}, open tables ${z.openTables}`);
}

const locked = (s: State, e?: Expense) => !!e?.shiftId && !!s.shifts.find(x => x.id === e.shiftId)?.closedAt;
export function saveExpense(s: State, me: Staff, e: Expense): State {
  boss(me); money(e.amount);
  if (!e.amount || !e.date) throw new Error('badAmount');
  const old = s.expenses.find(x => x.id === e.id);
  if (locked(s, old)) throw new Error('shiftClosed');
  // drawer money belongs to the shift it left; other expenses belong to the shift they were entered in
  const shiftId = old?.shiftId ?? openShift(s)?.id;
  if (e.fromDrawer && !shiftId) throw new Error('noShift');
  return audit({ ...s, expenses: upsert(s.expenses, { ...e, shiftId }) }, me.id,
    old ? `edit expense ${old.amount}>${e.amount}` : `add expense ${e.amount}`);
}
export function deleteExpense(s: State, me: Staff, id: string): State {
  manager(me);
  const e = s.expenses.find(x => x.id === id);
  if (!e || locked(s, e)) throw new Error('shiftClosed');
  return audit({ ...s, expenses: s.expenses.filter(x => x.id !== id) }, me.id, `delete expense ${e.category} ${e.amount}`);
}

export function saveItem(s: State, me: Staff, m: MenuItem): State {
  manager(me); money(m.price);
  if (!m.name.ckb.trim() || !m.name.en.trim() || !m.categoryId) throw new Error('needName');
  const old = s.menu.find(x => x.id === m.id);
  const next = { ...s, menu: upsert(s.menu, m) };
  return old && old.price !== m.price ? audit(next, me.id, `price ${m.name.en} ${old.price}>${m.price}`) : next;
}
export function saveCategory(s: State, me: Staff, c: Category): State {
  manager(me);
  if (!c.name.ckb.trim() || !c.name.en.trim()) throw new Error('needName');
  return { ...s, categories: upsert(s.categories, c) };
}

export function ledger(s: State, from: string, to: string, category = '') {
  const inRange = (d: string) => (!from || d >= from) && (!to || d <= to);
  const all = s.expenses.filter(e => inRange(e.date));
  const revenue = s.payments.filter(p => inRange(localDay(p.at))).reduce((n, p) => n + p.amount, 0);
  const spent = all.reduce((n, e) => n + e.amount, 0);
  return { rows: all.filter(e => !category || e.category === category), revenue, spent, net: revenue - spent };
}

export function csv(rows: unknown[][]) {
  const cell = (v: unknown) => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  return '\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\r\n');
}
// attribution row for exports; callers omit it under a white-label licence
export const toCsv = (rows: Expense[]) => csv([['date', 'category', 'amount_iqd', 'from_drawer', 'note'],
  ...rows.map(e => [e.date, e.category, e.amount, e.fromDrawer, e.note])]);
