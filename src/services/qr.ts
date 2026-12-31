import { modifiers } from '../db/seed';
import { addItem, send, State, uid } from './orders';

export interface Line { itemId: string; qty: number; mods: string[]; note?: string }
export interface Req { id: string; kind: 'order' | 'call' | 'stage'; tableId: string; token: string; lines: Line[]; at: string
  ids?: string[]; to?: 'preparingAt' | 'readyAt' | 'servedAt' }

export const newToken = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
export const ensureTokens = (s: State): State =>
  ({ ...s, handled: s.handled ?? [], qrTokens: Object.fromEntries(s.tables.filter(t => t.active).map(t => [t.id, s.qrTokens?.[t.id] ?? newToken()])) });

/** A table that just closed, merged or moved gets a new code. */
export function rotateClosed(before: State, after: State): State {
  const open = (s: State) => new Set(s.orders.filter(o => o.status === 'open').map(o => o.tableId));
  const now = open(after), qrTokens = { ...after.qrTokens };
  for (const t of open(before)) if (t && !now.has(t)) qrTokens[t] = newToken();
  return { ...after, qrTokens };
}
const done = (s: State, r: Req, staffId: string, action: string, reason?: string): State => ({ ...s,
  handled: [...(s.handled ?? []), r.id].slice(-500),
  audit: [...s.audit, { id: uid(), at: new Date().toISOString(), staffId, action, tableId: r.tableId, reason }] });
export const rotate = (s: State, tableId: string, staffId: string): State => ({ ...s,
  qrTokens: { ...s.qrTokens, [tableId]: newToken() },
  audit: [...s.audit, { id: uid(), at: new Date().toISOString(), staffId, action: 'new table code', tableId }] });

export function approve(s: State, r: Req, qty: number[], staffId: string, sendNow: boolean): State {
  if (s.handled?.includes(r.id)) throw new Error('handled');
  if (s.qrTokens?.[r.tableId] !== r.token) throw new Error('expired');
  if (!qty.some(n => n > 0)) throw new Error('nothingToAdd');
  let next = s;
  r.lines.forEach((l, i) => {
    for (let n = 0; n < qty[i]; n++) {
      const item = next.menu.find(m => m.id === l.itemId && !m.archived);
      if (!item) throw new Error('soldOut');
      next = addItem(next, r.tableId, item, staffId, modifiers.filter(m => l.mods.includes(m.id)), l.note);
    }
  });
  if (sendNow) next = send(next, r.tableId);
  return done(next, r, staffId, `approve guest order (${qty.join(',')})`);
}
export function dismiss(s: State, r: Req, staffId: string, reason = ''): State {
  if (s.handled?.includes(r.id)) throw new Error('handled');
  if (r.kind === 'order' && !reason.trim()) throw new Error('needReason');
  return done(s, r, staffId, r.kind === 'call' ? 'answer waiter call' : 'reject guest order', reason.trim() || undefined);
}

export function lookupCode(s: State, label: string, code: string) {
  const byCode = s.tables.find(t => s.qrTokens?.[t.id] === code);
  const table = label ? s.tables.find(t => t.label === label && t.active) ?? s.tables.find(t => t.label === label) : byCode;
  const why = !table ? (label ? 'noTable' : 'badCode') : !table.active ? 'archivedTable' : code && s.qrTokens?.[table.id] !== code ? 'badCode' : 'codeOk';
  return { table: table?.active ? table : undefined, why };
}
