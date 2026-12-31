import { categories, menu, tables } from '../db/seed';
import { addItem, requestBill, send, settle, State } from './orders';

export function sampleState(): State {
  let s: State = { orders: [], payments: [], audit: [], shifts: [], expenses: [], menu, categories, tables };
  const add = (t: string, ...ids: string[]) => ids.forEach(id => { s = addItem(s, t, menu.find(m => m.id === id)!, 's3'); });
  add('t2', 'latte', 'latte', 'crepe');
  add('t5', 'burger', 'lemon'); s = send(s, 't5');
  add('t9', 'turkish', 'cake', 'water'); s = requestBill(send(s, 't9'), 't9');
  add('t12', 'espresso'); s = settle(send(s, 't12'), 't12', 'cash', 'shift-demo');
  const ago: Record<string, number> = { t2: 4, t5: 22, t9: 55 };
  s.orders = s.orders.map(o => ({ ...o, openedAt: new Date(Date.now() - (ago[o.tableId!] ?? 90) * 60000).toISOString() }));
  return s;
}
