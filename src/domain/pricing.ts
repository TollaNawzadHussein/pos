import type { IQD, Order, OrderItem, TableState } from './types.js';

export const lineTotal = (i: OrderItem): IQD =>
  i.voidedAt ? 0 : (i.unitPrice + i.modifiers.reduce((s, m) => s + m.price, 0)) * i.qty;

export function totals(o: Order) {
  const subtotal = o.items.reduce((s, i) => s + lineTotal(i), 0);
  const d = o.discount;
  const raw = !d ? 0 : d.kind === 'amount' ? d.value : Math.round((subtotal * d.bp) / 10000);
  const discount = Math.min(Math.max(raw, 0), subtotal);
  const tax = Math.round(((subtotal - discount) * o.taxBp) / 10000);
  return { subtotal, discount, tax, total: subtotal - discount + tax };
}

/** Equal split in steps of the smallest note; the last share takes any remainder. */
export function splitEqual(total: IQD, ways: number, step = 250): IQD[] {
  if (!Number.isInteger(ways) || ways < 1) throw new Error('ways must be a positive integer');
  const share = Math.floor(total / ways / step) * step;
  return Array.from({ length: ways }, (_, n) => (n === ways - 1 ? total - share * (ways - 1) : share));
}

export function tableState(o?: Order): TableState {
  if (!o || o.status !== 'open') return 'available';
  if (o.billRequestedAt) return 'bill_requested';
  const live = o.items.filter(i => !i.voidedAt);
  return live.length > 0 && live.every(i => i.sentAt) ? 'sent' : 'seated';
}
