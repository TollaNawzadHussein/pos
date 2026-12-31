import { useState } from 'react';
import { BellRing, ChefHat, Circle, Clock3, Plus, Printer, ReceiptText, Search, Users } from 'lucide-react';
import { zones } from '../db/seed';
import { tableState, totals } from '../domain/pricing';
import type { DiningTable, Lang } from '../domain/types';
import { openOrder, State } from '../services/orders';
import { readyCount } from '../services/output';
import { money } from './i18n';

const STATUS = { available: ['#6F8F72', Circle], seated: ['#B7791F', Users], sent: ['#4A6A8A', ChefHat], bill_requested: ['#B4553A', ReceiptText] } as const;

/** Table seen from above: the top grows with capacity, one mark per chair. */
function Footprint({ seats }: { seats: number }) {
  const side = Math.max(1, Math.ceil(Math.min(seats, 10) / 2)), w = 8 + side * 8;
  return <svg width={w + 4} height="28" viewBox={`0 0 ${w + 4} 28`} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden className="opacity-60">
    <rect x="2" y="8" width={w} height="12" rx="3" />
    {Array.from({ length: Math.min(seats, 10) }, (_, i) => { const x = 8 + Math.floor(i / 2) * 8, y = i % 2 ? 24 : 4; return <path key={i} d={`M${x - 2} ${y}h4`} />; })}
  </svg>;
}

interface P { state: State; lang: Lang; t: (k: string) => string; pending: { tableId: string }[]; onPick: (id: string) => void; onTents?: () => void; onAdd?: () => void }

export function Floor({ state, lang, t, pending, onPick, onTents, onAdd }: P) {
  const [zone, setZone] = useState(''), [q, setQ] = useState('');
  const active = state.tables.filter(x => x.active);
  const card = (x: DiningTable) => {
    const o = openOrder(state, x.id), st = tableState(o), [color, Icon] = STATUS[st];
    const calls = pending.filter(p => p.tableId === x.id).length, ready = readyCount(o);
    return <button key={x.id} onClick={() => onPick(x.id)} className={`table-card ${st === 'available' ? 'is-free' : ''}`} style={{ borderInlineStartColor: color }}>
      <span className="flex w-full items-start justify-between"><span className="text-2xl font-bold">{x.label}</span><Footprint seats={x.seats} /></span>
      <span className="flex items-center gap-1.5 text-sm"><Icon size={16} strokeWidth={1.5} color={color} />{t(st)}
        {ready > 0 && <span className="ms-auto text-xs">{t('ready')} {ready}</span>}</span>
      <span className="flex w-full flex-wrap items-center justify-between gap-x-1 text-sm">
        <b className="whitespace-nowrap">{o ? money(totals(o).total, lang) : ''}</b>
        {o && <span className="flex items-center gap-1 whitespace-nowrap opacity-70"><Clock3 size={14} strokeWidth={1.5} />{Math.floor((Date.now() - Date.parse(o.openedAt)) / 60000)} {t('min')}</span>}
      </span>
      {calls > 0 && <span className="alert-dot" aria-label={t('pending')}><BellRing size={13} strokeWidth={1.5} />{calls}</span>}
    </button>;
  };
  return <>
    <div className="mb-5 flex flex-wrap items-center gap-2">
      {[{ id: '', name: { ckb: t('all'), en: t('all') } }, ...zones].map(z =>
        <button key={z.id} aria-pressed={zone === z.id} className={`pill ${zone === z.id ? 'pill-on' : ''}`} onClick={() => setZone(z.id)}>{z.name[lang]}</button>)}
      <label className="field ms-auto flex items-center gap-2"><Search size={16} strokeWidth={1.5} />
        <input className="w-24 bg-transparent outline-none" placeholder={t('search')} value={q} onChange={e => setQ(e.target.value)} /></label>
      {onTents && <button className="btn flex items-center gap-2" onClick={onTents}><Printer size={16} strokeWidth={1.5} />{t('tents')}</button>}
      {onAdd && <button className="btn flex items-center gap-2" onClick={onAdd}><Plus size={16} strokeWidth={1.5} />{t('addTable')}</button>}
      <button className="pill flex items-center gap-2" disabled={!pending.length} onClick={() => pending[0] && onPick(pending[0].tableId)}>
        <BellRing size={16} strokeWidth={1.5} />{t('pending')} {pending.length}</button>
    </div>
    {zones.filter(z => !zone || z.id === zone).map(z => {
      const all = active.filter(x => x.zoneId === z.id), shown = all.filter(x => x.label.includes(q.trim()));
      if (!shown.length) return null;
      return <section key={z.id} className="mb-6">
        <h2 className="mb-2 flex items-baseline justify-between border-b border-[var(--line)] pb-1">
          <b>{z.name[lang]}</b><span className="text-sm opacity-60">{t('occupied')} <bdi dir="ltr">{all.filter(x => openOrder(state, x.id)).length} / {all.length}</bdi></span></h2>
        <div className="floor">{shown.map(card)}</div>
      </section>;
    })}
  </>;
}
