import { menu } from './src/db/seed';
import * as s from './src/services/orders';
import { sampleState } from './src/services/sample';
const ok = (c: unknown, m: string) => { if (!c) throw new Error('FAIL ' + m); };
let x = sampleState();
x = s.transfer(x, 't2', 't1', 's2'); ok(s.openOrder(x, 't1') && !s.openOrder(x, 't2'), 'transfer');
x = s.merge(x, 't1', 't5', 's2'); ok(!s.openOrder(x, 't1') && s.openOrder(x, 't5')!.items.length === 4, 'merge');
x = s.send(x, 't5');
const before = s.due(x, s.openOrder(x, 't5')!);
x = s.paySelected(x, 't5', [s.openOrder(x, 't5')!.items[0].id], 'cash', 'sh', 's2');
ok(s.due(x, s.openOrder(x, 't5')!) < before, 'split by item');
x = s.settle(x, 't5', 'card', 'sh', 250); x = s.settle(x, 't5', 'cash', 'sh'); ok(!s.openOrder(x, 't5'), 'settle');
x = s.addItem(x, 't3', menu[0], 's3'); x = s.send(x, 't3');
let blocked = false; try { s.voidItem(x, 't3', s.openOrder(x, 't3')!.items[0].id, 's3', undefined, 'x'); } catch { blocked = true; }
ok(blocked, 'void needs manager');
console.log('all checks passed');
const y = s.settle(sampleState(), 't5', 'cash', 'sh', 1000);
for (const f of [() => s.merge(y, 't5', 't2', 's2'), () => s.voidItem(y, 't5', s.openOrder(y, 't5')!.items[0].id, 's2', { id: 's1', role: 'manager' } as never, 'x')]) {
  let stopped = false; try { f(); } catch { stopped = true; } ok(stopped, 'partly paid guard');
}
console.log('guards passed');
import * as mg from './src/services/manage';
const boss = { id: 's1', role: 'manager' } as never;
let z = mg.startShift(sampleState(), boss, 10000);
const id = mg.openShift(z)!.id;
z = s.settle(z, 't5', 'cash', id);
z = mg.saveExpense(z, boss, { id: 'e1', category: 'water', amount: 2000, date: mg.localDay(new Date().toISOString()), fromDrawer: true, createdBy: 's1' });
const r = mg.zReport(z, mg.openShift(z)!);
ok(r.expected === 10000 + r.cash - 2000 && r.tickets === 1, 'z report');
let refused = false; try { mg.closeShift(z, boss, r.expected, false); } catch { refused = true; } ok(refused, 'open tables warning');
z = mg.closeShift(z, boss, r.expected, true);
refused = false; try { mg.deleteExpense(z, boss, 'e1'); } catch { refused = true; } ok(refused, 'closed shift locked');
console.log('finance checks passed');
import * as o from './src/services/output';
let k = s.send(s.addItem(sampleState(), 't1', menu[0], 's3'), 't1');
ok(!/price|amount|total/i.test(JSON.stringify(o.tickets(k, 'en'))), 'kds has no prices');
const tk = o.tickets(k, 'en').find(x => x.table === '1')!;
k = o.advance(k, tk.lines.map(l => l.id), 'readyAt'); ok(o.readyCount(s.openOrder(k, 't1')) === 1, 'ready');
k = o.advance(k, tk.lines.map(l => l.id), 'servedAt'); ok(!o.tickets(k, 'en').some(x => x.table === '1'), 'served leaves');
ok(o.parseBackup(o.backup(k)).orders.length === k.orders.length, 'round trip');
for (const t of ['x', '{}', o.backup(k).replace('"version":4', '"version":9'), o.backup(k).replace(/"amount":\d+/, '"amount":-1')]) {
  let no = false; try { o.parseBackup(t); } catch { no = true; } ok(no, 'bad backup');
}
ok(o.restore(z, k, 's1').audit.length > z.audit.length, 'audit kept');
console.log('phase 4 checks passed');
import * as q from './src/services/qr';
const g = q.ensureTokens(sampleState());
const rq = { id: 'r1', kind: 'order' as const, tableId: 't1', token: g.qrTokens!.t1, lines: [{ itemId: menu[0].id, qty: 2, mods: [], note: 'hot' }], at: '' };
const a = q.approve(g, rq, [2], 's3', true); ok(s.openOrder(a, 't1')!.items[0].qty === 2, 'approve');
let dup = false; try { q.approve(a, rq, [2], 's3', true); } catch { dup = true; } ok(dup, 'no double approve');
ok(q.rotateClosed(a, s.settle(a, 't1', 'cash', 'sh')).qrTokens!.t1 !== rq.token, 'rotate on close');
console.log('qr checks passed');
import * as v from './src/services/venue';
const base = q.ensureTokens(sampleState());
const nt = { id: 'n1', zoneId: 'z-vip', label: 'V1', seats: 6, active: true };
const w = v.saveTable(base, boss, nt); ok(w.tables.length === 21 && w.qrTokens!.n1, 'add table');
ok(v.saveTable(w, boss, { ...nt, active: false }).tables.find(x => x.id === 'n1')!.active === false, 'archive');
for (const f of [() => v.saveTable(w, boss, { ...base.tables[4], active: false }), () => v.saveTable(w, boss, { ...nt, active: false }, ['n1']),
  () => v.wipe(w, boss, true), () => o.restore({ ...w, venueId: 'a' }, { ...w, venueId: 'b' }, 's1')]) {
  let no = false; try { f(); } catch { no = true; } ok(no, 'venue guard');
}
ok(v.health(w, [{ id: 's1', role: 'owner', active: true } as never], true).every(x => x[1]), 'health');
console.log('venue checks passed');
import * as va from './src/services/vault';
(async () => {
  const v = await va.seal([{ id: 'p', date: '2026-12-29', kind: 'salary', person: 'Zed', amount: 500000 }], 'long passphrase');
  ok(!JSON.stringify(v).includes('Zed') && (await va.unseal(v, 'long passphrase'))[0].amount === 500000, 'vault');
  let no = false; try { await va.unseal(v, 'wrong passphrase'); } catch { no = true; } ok(no, 'wrong pass');
  console.log('vault checks passed');
})().catch(e => { console.error(e); process.exit(1); });
import { d, badini } from './src/ui/i18n';
const missing = Object.keys(d).filter(k => !badini[k]);
console.log(missing.length ? 'MISSING BADINI ' + missing.join() : 'badini parity passed');
import * as st from './src/services/staff';
(async () => {
  const throws = async (f: () => unknown) => { try { await f(); return false; } catch { return true; } };
  ok(await throws(() => st.preparePin([], '123456')), 'weak pin');
  let s0 = st.createOwner({ ...sampleState(), staff: [] }, 'Owner', await st.preparePin([], '804213'));
  const boss0 = s0.staff![0];
  ok(await throws(() => st.preparePin(s0.staff!, '804213')), 'pin reuse');
  const m0 = { ...boss0, id: 'm', name: 'M', role: 'manager' as const, ...(await st.preparePin(s0.staff!, '519374')) };
  s0 = st.saveStaff(s0, boss0, m0);
  ok(await throws(() => st.saveStaff(s0, m0, { ...boss0, name: 'x' })), 'manager cannot edit owner');
  ok(await throws(() => st.saveStaff(s0, boss0, { ...boss0, active: false })), 'last owner stays');
  ok(!JSON.stringify(s0).includes('804213') && !o.backup(s0).includes('pinHash'), 'no pins in data or backup');
  console.log('staff checks passed');
})().catch(e => { console.error(e); process.exit(1); });
import * as rs from './src/services/receiptSettings';
const base2 = sampleState(), owner2 = { id: 'o', role: 'owner' } as never;
const saved2 = rs.saveReceipt(base2, owner2, { ...rs.receiptFields(undefined), name: ' Cafe ', phone: '0750', total: 1, payments: [] } as never);
ok(saved2.settings!.name === 'Cafe' && saved2.orders === base2.orders && saved2.payments === base2.payments && !('total' in saved2.settings!), 'receipt edit is limited');
let denied = false; try { rs.saveReceipt(base2, { id: 'c', role: 'cashier' } as never, rs.receiptFields(undefined)); } catch { denied = true; }
ok(denied && rs.tableCode('2') === 'T-02', 'receipt role and table code');
console.log('receipt checks passed');
import { findByPin } from './src/services/pin';
(async () => {
  const boss3 = { id: 'o', role: 'owner', active: true, name: 'o' } as never;
  // a backup cannot rewrite or remove an entry that is already on the device
  const now3 = { ...sampleState(), audit: [{ id: 'v1', at: 'a', staffId: 's', action: 'void', reason: 'real' }] };
  const file3 = { ...sampleState(), audit: [{ id: 'v1', at: 'a', staffId: 's', action: 'void', reason: 'edited' }] };
  ok(o.restore(now3, file3, 'o').audit.find(a => a.id === 'v1')!.reason === 'real', 'audit protected on restore');
  // a failed transfer or payment leaves the input untouched
  const base3 = sampleState(), copy = JSON.stringify(base3);
  for (const f of [() => s.transfer(base3, 't2', 't5', 'o'), () => s.settle(base3, 't5', 'cash', 'sh', -5), () => s.settle(base3, 't5', 'cash', 'sh', 0.5)]) {
    let no = false; try { f(); } catch { no = true; } ok(no && JSON.stringify(base3) === copy, 'all or nothing');
  }
  // wipe leaves no test data, tables or old codes behind
  const dirty = q.ensureTokens({ ...sampleState(), orders: [], tables: [...sampleState().tables, { id: 'test', zoneId: 'z-vip', label: 'X', seats: 2, active: true }],
    expenses: [{ id: 'e', category: 'water', amount: 1, date: '2026-12-30', fromDrawer: false, createdBy: 'o' }] });
  const clean = v.wipe(dirty, boss3, true, sampleState().tables);
  ok(clean.tables.length === 20 && !clean.expenses.length && !clean.payments.length && clean.qrTokens!.t1 !== dirty.qrTokens!.t1, 'clean wipe');
  // 5000 orders back up and validate quickly, with matching counts
  const one = sampleState().orders[0];
  const big = { ...sampleState(), payments: [], orders: Array.from({ length: 5000 }, (_, i) => ({ ...one, id: `o${i}`, status: 'paid' as const })) };
  const t0 = performance.now(), back = o.parseBackup(o.backup(big)), ms = Math.round(performance.now() - t0);
  ok(back.orders.length === 5000 && ms < 3000, 'backup size and time');
  const real = await st.preparePin([], '730518');
  const staff3 = [{ ...(boss3 as object), ...real }] as never;
  for (let i = 0; i < 5; i++) await findByPin(staff3, '000001');
  let locked = false; try { await findByPin(staff3, '730518'); } catch { locked = true; }
  ok(locked, 'pin lockout');
  console.log(`hardening checks passed (5000-order round trip ${ms} ms)`);
})().catch(e => { console.error(e); process.exit(1); });
