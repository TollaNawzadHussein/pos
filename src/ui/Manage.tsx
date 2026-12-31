import { isBoss } from '../domain/types';
import { ReactNode, useState } from 'react';
import { ReceiptText } from 'lucide-react';
import type { Category, Expense, Lang, MenuItem, Shift, Staff } from '../domain/types';
import * as m from '../services/manage';
import { State, uid } from '../services/orders';
import { money } from './i18n';
import { compress } from './image';
import { signed } from './Branding';
import { ZSlip } from './Print';

export interface P { state: State; me: Staff; staff: Staff[]; lang: Lang; t: (k: string) => string; run: (f: (s: State) => State) => boolean }
const kinds: Expense['category'][] = ['water', 'electricity', 'generator', 'rent', 'equipment', 'supplies'];
const Row = ({ label, children }: { label: string; children: ReactNode }) =>
  <div className="flex justify-between gap-2 py-1"><span>{label}</span><b>{children}</b></div>;
const Photo = ({ t, value, set }: { t: P['t']; value?: string; set: (v?: string) => void }) =>
  <label className="btn flex items-center gap-2">{t('photo')}
    <input type="file" accept="image/*" className="w-40 text-xs" onChange={async e => {
      const f = e.target.files?.[0]; if (f) try { set(await compress(f)); } catch { e.target.value = ''; } }} />
    {value && <><img src={value} alt="" className="h-10 w-10 rounded object-cover" /><button type="button" onClick={e => { e.preventDefault(); set(undefined); }}>✕</button></>}
  </label>;

export function Finance({ state, me, lang, t, run }: P) {
  const blank = (): Expense => ({ id: uid(), category: 'water', amount: 0, date: m.localDay(new Date().toISOString()), fromDrawer: false, createdBy: me.id });
  const [f, setF] = useState(blank), [from, setFrom] = useState(''), [to, setTo] = useState(''), [cat, setCat] = useState('');
  const [del, setDel] = useState(''), [view, setView] = useState('');
  const L = m.ledger(state, from, to, cat);
  const csv = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([signed(m.toCsv(L.rows))], { type: 'text/csv' })); a.download = 'expenses.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const options = kinds.map(k => <option key={k} value={k}>{t(k)}</option>);
  return <>
    <div className="panel grid gap-2 rounded-xl p-3 sm:grid-cols-3">
      <select className="field panel" value={f.category} onChange={e => setF({ ...f, category: e.target.value as Expense['category'] })}>{options}</select>
      <input className="field" type="number" min={0} placeholder={t('amount')} value={f.amount || ''} onChange={e => setF({ ...f, amount: +e.target.value })} />
      <input className="field" type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} />
      <input className="field" placeholder={t('note')} value={f.note ?? ''} onChange={e => setF({ ...f, note: e.target.value })} />
      <label className="flex items-center gap-2"><input type="checkbox" checked={f.fromDrawer} onChange={e => setF({ ...f, fromDrawer: e.target.checked })} />{t('drawer')}</label>
      <Photo t={t} value={f.receipt} set={receipt => setF(x => ({ ...x, receipt }))} />
      <button className="btn bg-teal-600 text-white" onClick={() => run(s => m.saveExpense(s, me, f)) && setF(blank())}>{t('save')}</button>
    </div>
    <div className="my-3 flex flex-wrap gap-2">
      <input className="field" type="date" aria-label={t('from')} value={from} onChange={e => setFrom(e.target.value)} />
      <input className="field" type="date" aria-label={t('to')} value={to} onChange={e => setTo(e.target.value)} />
      <select className="field panel" value={cat} onChange={e => setCat(e.target.value)}><option value="">{t('all')}</option>{options}</select>
      <button className="btn" onClick={csv}>CSV</button>
    </div>
    <div className="panel rounded-xl p-3">
      <Row label={t('revenue')}>{money(L.revenue, lang)}</Row><Row label={t('expenses')}>{money(L.spent, lang)}</Row>
      <Row label={t('net')}><span dir="ltr" className={L.net < 0 ? 'text-red-500' : 'text-emerald-500'}>{money(L.net, lang)}</span></Row>
    </div>
    {L.rows.map(e => <div key={e.id} className="flex flex-wrap items-center gap-2 border-b border-slate-500/30 py-2">
      <span className="flex-1">{e.date} <b>{t(e.category)}</b> {e.note}</span><b>{money(e.amount, lang)}</b>
      {e.receipt && <button className="btn" onClick={() => setView(e.receipt!)}><ReceiptText size={18} strokeWidth={1.5} /></button>}
      <button className="btn" onClick={() => setF(e)}>{t('edit')}</button>
      {isBoss(me) && <button className="btn text-red-500" onClick={() => del === e.id ? run(s => m.deleteExpense(s, me, e.id)) : setDel(e.id)}>{t(del === e.id ? 'sure' : 'remove')}</button>}
    </div>)}
    {view && <button className="fixed inset-0 z-30 grid place-items-center bg-black/80 p-4" onClick={() => setView('')}><img src={view} alt="" className="max-h-full" /></button>}
  </>;
}

export function MenuManager({ state, me, lang, t, run }: P) {
  const blank = (): MenuItem => ({ id: uid(), categoryId: state.categories.find(c => !c.archived)?.id ?? '', name: { ckb: '', en: '' }, price: 0, station: 'bar', inStock: true });
  const newCat = (): Category => ({ id: uid(), name: { ckb: '', en: '' }, sort: state.categories.length + 1 });
  const [f, setF] = useState(blank), [c, setC] = useState(newCat);
  const names = <T extends MenuItem | Category>(x: T, set: (v: T) => void) => (['ckb', 'en'] as const).map(l =>
    <input key={l} className="field" dir={l === 'ckb' ? 'rtl' : 'ltr'} placeholder={`${t('name')} (${l})`} value={x.name[l]}
      onChange={e => set({ ...x, name: { ...x.name, [l]: e.target.value } })} />);
  return <>
    <div className="panel grid gap-2 rounded-xl p-3 sm:grid-cols-3">{names(c, setC)}
      <button className="btn" onClick={() => run(s => m.saveCategory(s, me, c)) && setC(newCat())}>{t('saveCat')}</button></div>
    <div className="my-2 flex flex-wrap gap-2">{state.categories.map(x => <span key={x.id} className={`btn flex gap-3 ${x.archived ? 'opacity-50' : ''}`}>
      <button onClick={() => setC(x)}>{x.name[lang]} ✎</button>
      <button onClick={() => run(s => m.saveCategory(s, me, { ...x, archived: !x.archived }))}>{t(x.archived ? 'restore' : 'archive')}</button></span>)}</div>
    <div className="panel grid gap-2 rounded-xl p-3 sm:grid-cols-3">{names(f, setF)}
      <input className="field" type="number" min={0} placeholder={t('price')} value={f.price || ''} onChange={e => setF({ ...f, price: +e.target.value })} />
      <select className="field panel" value={f.categoryId} onChange={e => setF({ ...f, categoryId: e.target.value })}>
        {state.categories.filter(x => !x.archived).map(x => <option key={x.id} value={x.id}>{x.name[lang]}</option>)}</select>
      <select className="field panel" value={f.station} onChange={e => setF({ ...f, station: e.target.value as MenuItem['station'] })}>
        <option value="bar">{t('bar')}</option><option value="kitchen">{t('kitchen')}</option></select>
      <Photo t={t} value={f.image} set={image => setF(x => ({ ...x, image }))} />
      <button className="btn bg-teal-600 text-white" onClick={() => run(s => m.saveItem(s, me, f)) && setF(blank())}>{t('save')}</button>
    </div>
    {state.menu.map(x => <div key={x.id} className={`flex flex-wrap items-center gap-2 border-b border-slate-500/30 py-2 ${x.archived ? 'opacity-50' : ''}`}>
      {x.image && <img src={x.image} alt="" className="h-10 w-10 rounded object-cover" />}
      <span className="flex-1">{x.name[lang]}</span><b>{money(x.price, lang)}</b>
      <button className={`btn ${x.inStock ? 'text-emerald-500' : 'bg-red-600 text-white'}`} onClick={() => run(s => m.saveItem(s, me, { ...x, inStock: !x.inStock }))}>{t(x.inStock ? 'inStock' : 'soldOut')}</button>
      <button className="btn" onClick={() => setF(x)}>{t('edit')}</button>
      <button className="btn" onClick={() => run(s => m.saveItem(s, me, { ...x, archived: !x.archived }))}>{t(x.archived ? 'restore' : 'archive')}</button>
    </div>)}
  </>;
}

export function ShiftPanel({ state, me, staff, lang, t, run, print }: P & { print: (n: ReactNode) => void }) {
  const sh = m.openShift(state);
  const [cash, setCash] = useState(''), [accept, setAccept] = useState(false);
  const who = (id?: string) => { const x = staff.find(v => v.id === id); return x ? x.name : '-'; };
  const when = (iso: string) => new Date(iso).toLocaleString('en-GB');
  const Report = ({ s }: { s: Shift }) => {
    const z = s.report ?? m.zReport(state, s);
    return <div className="panel my-2 rounded-xl p-3">
      <p>{who(s.openedBy)}، {when(s.openedAt)}{s.closedAt && ` - ${when(s.closedAt)} (${who(s.closedBy)})`}</p>
      {(['openingCash', 'cash', 'card', 'expenses', 'drawerExpenses', 'expected'] as const).map(k => <Row key={k} label={t(k)}>{money(z[k], lang)}</Row>)}
      <Row label={t('tickets')}>{z.tickets}</Row><Row label={t('openCount')}>{z.openTables}</Row><Row label={t('unpaid')}>{z.unpaid}</Row>
      {s.countedCash !== undefined && <><Row label={t('counted')}>{money(s.countedCash, lang)}</Row>
        <Row label={t('difference')}><span dir="ltr">{money(s.countedCash - z.expected, lang)}</span></Row></>}
      <button className="btn" onClick={() => print(<ZSlip z={z} counted={s.countedCash} lang={lang} t={t} />)}>{t('print')}</button>
    </div>;
  };
  const amount = (label: string) => <input className="field" type="number" min={0} placeholder={t(label)} value={cash} onChange={e => setCash(e.target.value)} />;
  const done = (ok: boolean) => { if (ok) { setCash(''); setAccept(false); } };
  return <>
    {!sh ? <div className="flex gap-2">{amount('openingCash')}
      <button className="btn bg-teal-600 text-white" onClick={() => done(run(s => m.startShift(s, me, cash === '' ? -1 : +cash)))}>{t('openShift')}</button></div>
    : <><Report s={sh} />
      {m.zReport(state, sh).openTables > 0 && <label className="mb-2 flex gap-2 rounded-xl bg-red-700 p-3 text-white">
        <input type="checkbox" checked={accept} onChange={e => setAccept(e.target.checked)} />{t('acceptOpen')}</label>}
      <div className="flex gap-2">{amount('counted')}
        <button className="btn bg-red-600 text-white" onClick={() => done(run(s => m.closeShift(s, me, cash === '' ? -1 : +cash, accept)))}>{t('closeShift')}</button></div></>}
    {state.shifts.filter(s => s.closedAt).reverse().map(s => <Report key={s.id} s={s} />)}
    <h2 className="mt-4 font-bold">{t('audit')}</h2>
    <ul className="text-sm">{state.audit.filter(a => a.action === 'void').reverse().map(a => <li key={a.id} className="border-b border-slate-500/30 py-2">
      {who(a.staffId)} ({t('approved')} {who(a.approvedBy)})، {t('table')} {state.tables.find(x => x.id === a.tableId)?.label}، {a.itemName}، {a.reason}، <span dir="ltr">{when(a.at)}</span></li>)}</ul>
  </>;
}
