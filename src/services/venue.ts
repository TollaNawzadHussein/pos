import { isBoss } from '../domain/types';
import type { DiningTable, Staff } from '../domain/types';
import { State, uid } from './orders';
import { backup, parseBackup, tickets } from './output';
import { newToken } from './qr';

const log = (s: State, staffId: string, action: string): State =>
  ({ ...s, audit: [...s.audit, { id: uid(), at: new Date().toISOString(), staffId, action }] });
const manager = (me: Staff) => { if (!isBoss(me)) throw new Error('needManager'); };

/** Adds, edits, archives or restores a table. Tables are archived, never erased, so history stays readable. */
export function saveTable(s: State, me: Staff, t: DiningTable, pending: string[] = []): State {
  manager(me);
  const label = t.label.trim();
  if (!label || !Number.isInteger(t.seats) || t.seats < 1) throw new Error('badTable');
  if (s.tables.some(x => x.id !== t.id && x.active && t.active && x.label === label)) throw new Error('dupTable');
  if (!t.active && (s.orders.some(o => o.status === 'open' && o.tableId === t.id) || pending.includes(t.id))) throw new Error('tableInUse');
  const old = s.tables.find(x => x.id === t.id), next = { ...t, label };
  return log({ ...s, tables: old ? s.tables.map(x => (x.id === t.id ? next : x)) : [...s.tables, next],
    qrTokens: { ...s.qrTokens, [t.id]: t.active && old?.active ? s.qrTokens?.[t.id] ?? newToken() : newToken() } },
    me.id, `${!old ? 'add' : t.active ? 'edit' : 'archive'} table ${label}`);
}

/** Clears business records. The audit log is kept. */
export function wipe(s: State, me: Staff, keepMenu: boolean, defaultTables?: DiningTable[]): State {
  manager(me);
  if (s.orders.some(o => o.status === 'open') || s.shifts.some(x => !x.closedAt)) throw new Error('closeFirst');
  // every table gets a new code, so old test slips stop working
  const tables = defaultTables ?? s.tables;
  const qrTokens = Object.fromEntries(tables.filter(t => t.active).map(t => [t.id, newToken()]));
  return log({ ...s, tables, qrTokens, orders: [], payments: [], expenses: [], shifts: [], vault: undefined, handled: s.handled,
    menu: keepMenu ? s.menu : [], categories: keepMenu ? s.categories : [] }, me.id, 'wipe data');
}

const hasMoneyKey = (v: unknown): boolean => !!v && typeof v === 'object' &&
  Object.entries(v).some(([k, x]) => /price|amount|total|tax|discount/i.test(k) || hasMoneyKey(x));

export function health(s: State, staff: Staff[], printCss: boolean): [string, boolean][] {
  let data = true; try { parseBackup(backup(s)); } catch { data = false; }
  return [['hData', data], ['hPrint', printCss], ['hKds', !hasMoneyKey(tickets(s, 'en'))],
    ['hManager', staff.some(x => x.active && x.role === 'owner')]];
}
