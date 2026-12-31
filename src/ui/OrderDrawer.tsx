import { isBoss } from '../domain/types';
import { useState } from 'react';
import { Printer, X } from 'lucide-react';
import { modifiers } from '../db/seed';
import { lineTotal, splitEqual, tableState, totals } from '../domain/pricing';
import type { Lang, Staff } from '../domain/types';
import * as svc from '../services/orders';
import { openShift } from '../services/manage';
import { money } from './i18n';
import { authApi } from '../services/auth';

interface Props {
  tableId: string; state: svc.State; me: Staff; staff: Staff[]; lang: Lang; t: (k: string) => string;
  run: (f: (s: svc.State) => svc.State) => boolean; onClose: () => void; onMove: (id: string) => void; onBill: (orderId: string) => void; onTicket: () => void; extra?: React.ReactNode;
}

export function OrderDrawer({ tableId, state, me, staff, lang, t, run, onClose, onMove, onBill, onTicket, extra }: Props) {
  const o = svc.openOrder(state, tableId);
  const [cat, setCat] = useState(''), [q, setQ] = useState(''), [mods, setMods] = useState<string[]>([]);
  const [sel, setSel] = useState<string[]>([]), [ways, setWays] = useState(2);
  const [voiding, setVoiding] = useState(''), [reason, setReason] = useState(''), [mpin, setMpin] = useState('');
  const sum = o && totals(o), left = o ? svc.due(state, o) : 0;
  const shiftId = openShift(state)?.id ?? '';
  const payer = isBoss(me) || me.role === 'cashier', canPay = payer && !!shiftId;
  const categories = state.categories.filter(c => !c.archived);
  const share = o ? Math.min(splitEqual(sum!.total, ways)[0] || left, left) : 0;
  // last share absorbs the rounding remainder
  const shareNow = left < share * 2 ? left : share;
  const list = state.menu.filter(m => !m.archived && categories.some(c => c.id === m.categoryId) && (!cat || m.categoryId === cat) && (m.name.ckb + m.name.en).toLowerCase().includes(q.toLowerCase()));

  async function doVoid() {
    let boss: Staff | undefined;
    try { const ok = await authApi<{ id: string }>('verify', { pin: mpin }); boss = staff.find(x => x.id === ok.id); } catch (e) { setMpin(''); run(() => { throw e; }); return; }
    if (run(s => svc.voidItem(s, tableId, voiding, me.id, boss, reason))) { setVoiding(''); setReason(''); }
    setMpin('');
  }

  return (
    <aside className="panel drawer fixed inset-y-0 end-0 z-20 flex w-full max-w-md flex-col gap-3 overflow-y-auto p-4 shadow-2xl">
      <header className="flex items-center justify-between">
        <h2 className="text-xl font-bold">{t('table')} {state.tables.find(x => x.id === tableId)?.label}
          <span className="ms-2 text-sm opacity-70">{t(tableState(o))}</span></h2>
        <button className="btn" onClick={onClose} aria-label={t('close')}><X strokeWidth={1.75} /></button>
      </header>
      {extra}

      {o?.items.filter(i => !i.voidedAt).map(i => (
        <div key={i.id} className="border-b border-slate-500/30 pb-2">
          <div className="flex items-center gap-2">
            {canPay && <input type="checkbox" className="h-5 w-5" checked={sel.includes(i.id)}
              onChange={() => setSel(sel.includes(i.id) ? sel.filter(x => x !== i.id) : [...sel, i.id])} />}
            <div className="flex-1">
              <b>{i.name[lang]}</b> {i.sentAt && <span className="text-sky-500">✓ {t('sent')}</span>}
              <div className="text-sm opacity-70">{[...i.modifiers.map(m => m.name[lang]), i.sentAt && i.note].filter(Boolean).join(' + ')}</div>
            </div>
            {i.sentAt ? <><span>× {i.qty}</span><button className="btn text-red-500" onClick={() => setVoiding(i.id)}>{t('void')}</button></>
              : <><button className="btn" onClick={() => run(s => svc.changeQty(s, tableId, i.id, -1))}>−</button><span>{i.qty}</span>
                <button className="btn disabled:opacity-40" disabled={!state.menu.some(x => x.id === i.itemId && x.inStock && !x.archived)}
                  onClick={() => run(s => svc.changeQty(s, tableId, i.id, 1))}>+</button></>}
            <span className="w-24 text-end">{money(lineTotal(i), lang)}</span>
          </div>
          {!i.sentAt && <input className="field mt-1 w-full" placeholder={t('note')} value={i.note ?? ''}
            onChange={e => run(s => svc.setNote(s, tableId, i.id, e.target.value))} />}
          {voiding === i.id && <div className="mt-2 grid grid-cols-2 gap-2">
            <input className="field col-span-2" placeholder={t('reason')} value={reason} onChange={e => setReason(e.target.value)} />
            <input className="field" type="password" inputMode="numeric" maxLength={6} placeholder={t('mpin')} value={mpin} onChange={e => setMpin(e.target.value)} />
            <button className="btn bg-red-600 text-white" onClick={doVoid}>{t('void')}</button>
          </div>}
        </div>
      ))}

      {o && sum && <>
        <div className="flex justify-between"><span>{t('subtotal')}</span><span>{money(sum.subtotal, lang)}</span></div>
        <div className="flex justify-between text-xl font-bold"><span>{t('total')}</span><span>{money(sum.total, lang)}</span></div>
        {left < sum.total && <div className="flex justify-between"><span>{t('due')}</span><span>{money(left, lang)}</span></div>}
        <button className="btn bg-[#4A6A8A] text-white" onClick={() => run(s => svc.send(s, tableId))}>{t('send')}</button>
        <div className="grid grid-cols-2 gap-2"><button className="btn" onClick={() => onBill(o.id)}><Printer className="inline" size={18} strokeWidth={1.5} /> {t('print')}</button>
          <button className="btn" onClick={onTicket}><Printer className="inline" strokeWidth={1.5} /> {t('ticket')}</button></div>
        <div className="grid grid-cols-3 gap-2">
          <button className="btn" onClick={() => run(s => svc.requestBill(s, tableId))}>{t('bill')}</button>
          {(['transfer', 'merge'] as const).map(m => <button key={m} className="btn" onClick={() => onMove(m)}>{t(m)}</button>)}
        </div>
        {payer && !shiftId && <p className="text-amber-500">{t('noShift')}</p>}
        {canPay && <>
          <div className="grid grid-cols-2 gap-2">{(['cash', 'card'] as const).map(m =>
            <button key={m} className="btn bg-teal-600 text-white" onClick={() => run(s => svc.settle(s, tableId, m, shiftId))}>{t(m)}</button>)}</div>
          <details><summary className="cursor-pointer py-2 font-bold">{t('split')}</summary>
            <label className="flex items-center gap-2">{t('equal')}
              <input className="field w-20" type="number" min={2} max={20} value={ways} onChange={e => setWays(Math.max(2, Math.min(20, +e.target.value | 0)))} />
              {money(shareNow, lang)}</label>
            {(['cash', 'card'] as const).map(m => <div key={m} className="mt-2 grid grid-cols-2 gap-2">
              <button className="btn" onClick={() => run(s => svc.settle(s, tableId, m, shiftId, shareNow))}>{t('payShare')}: {t(m)}</button>
              <button className="btn" onClick={() => run(s => svc.paySelected(s, tableId, sel, m, shiftId, me.id)) && setSel([])}>{t('paySel')}: {t(m)}</button>
            </div>)}
          </details>
        </>}
      </>}

      <input className="field" placeholder={t('search')} value={q} onChange={e => setQ(e.target.value)} />
      <div className="flex flex-wrap gap-2">{[{ id: '', name: { ckb: t('all'), en: t('all') } }, ...categories].map(c =>
        <button key={c.id} className={`btn ${cat === c.id ? 'bg-teal-600 text-white' : ''}`} onClick={() => setCat(c.id)}>{c.name[lang]}</button>)}</div>
      <div className="flex flex-wrap gap-2 text-sm">{modifiers.map(m =>
        <button key={m.id} aria-pressed={mods.includes(m.id)} className={`btn ${mods.includes(m.id) ? 'ring-2 ring-teal-500' : ''}`}
          onClick={() => setMods(mods.includes(m.id) ? mods.filter(x => x !== m.id) : [...mods, m.id])}>{m.name[lang]}{m.price ? ` +${m.price}` : ''}</button>)}</div>
      <div className="grid grid-cols-2 gap-2">{list.map(m =>
        <button key={m.id} disabled={!m.inStock} className="btn min-h-20 disabled:opacity-40" onClick={() => {
          if (run(s => svc.addItem(s, tableId, m, me.id, modifiers.filter(x => mods.includes(x.id))))) setMods([]); 
        }}>{m.image && <img src={m.image} alt="" className="mx-auto h-16 w-full rounded object-cover" />}<b className="block">{m.name[lang]}</b>{!m.inStock && <span className="block text-red-500">{t('soldOut')}</span>}<span className="text-sm opacity-70">{money(m.price, lang)}</span></button>)}</div>
    </aside>
  );
}
