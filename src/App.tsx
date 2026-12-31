import { isBoss } from './domain/types';
import { ReactNode, useEffect, useRef, useState } from 'react';
import type { Lang, Staff } from './domain/types';
import * as svc from './services/orders';
import * as store from './services/store';
import { Finance, MenuManager, ShiftPanel } from './ui/Manage';
import * as out from './services/output';
import { DataPage } from './ui/Data';
import { Kds } from './ui/Kds';
import { KitchenTicket, Preview, Receipt } from './ui/Print';
import * as qr from './services/qr';
import { QrCards, Requests, useGuests } from './ui/Guests';
import { ChefHat, Database, LayoutGrid, LucideIcon, Receipt as ReceiptIcon, Settings as Cog, Timer, UtensilsCrossed, Wallet } from 'lucide-react';
import { Settings } from './ui/Settings';
import { applyTheme } from './ui/theme';
import { Moon, Sun } from 'lucide-react';
import { CodeLookup } from './ui/CodeLookup';
import { Payroll } from './ui/Payroll';
import { auditText } from './ui/audit';
import { authApi, Session } from './services/auth';
import { AuthError, NotCashier } from './ui/Gate';
import { Setup } from './ui/Staff';
import { QrExport } from './ui/QrExport';
import { Floor } from './ui/Floor';
import { money, tr, UiLang } from './ui/i18n';
import { OrderDrawer } from './ui/OrderDrawer';
import { PinModal } from './ui/PinModal';


const icons: Record<string, LucideIcon> = { map: LayoutGrid, kds: ChefHat, finance: Wallet, menu: UtensilsCrossed, shift: Timer, receipts: ReceiptIcon, data: Database, settings: Cog };

export default function Root() {
  const [initial, setInitial] = useState<svc.State>(), [failed, setFailed] = useState(false);
  useEffect(() => { store.load().then(setInitial, () => setFailed(true)); }, []);
  // never start from sample data if saved data could not be read
  if (failed) return <p className="p-6">داتاکە نەخوێندرایەوە. لاپەڕەکە نوێ بکەرەوە.</p>;
  return initial ? <App initial={initial} /> : null;
}

function App({ initial }: { initial: svc.State }) {
  const [state, setState] = useState(() => qr.ensureTokens(initial)), [wide, setWide] = useState(false), [page, setPage] = useState('map');
  const [meId, setMe] = useState('');
  const [session, setSession] = useState<Session>(), [authError, setAuthError] = useState(false);
  const staff: Staff[] = session?.users ?? state.staff ?? [], me = session?.users?.find(x => x.id === meId && x.active);
  const latest = useRef(state); latest.current = state;
  const [ui, setUi] = useState<UiLang>(() => { const v = localStorage.getItem('cafe-lang'); return v === 'bad' || v === 'en' ? v : 'ckb'; }), [dark, setDark] = useState(false);
  const [open, setOpen] = useState(''), [move, setMove] = useState(''), [pinOpen, setPin] = useState(false);
  const [showAudit, setAudit] = useState(false), [error, setError] = useState(''), [, tick] = useState(0);
  const [doc, setDoc] = useState<ReactNode>();
  const lang: Lang = ui === 'en' ? 'en' : 'ckb';
  const t = tr(ui);
  useEffect(() => { localStorage.setItem('cafe-lang', ui); }, [ui]);
  // network results are applied to the newest state, never to an older copy
  const refresh = () => { setAuthError(false); authApi('status').then(setSession, () => setAuthError(true)); };
  useEffect(refresh, []);
  const signOut = () => { setMe(''); setOpen(''); setSession(x => x && { initialized: true }); authApi('logout').catch(() => {}); };
  // keep names (never PIN hashes) with the records, for receipts and reports
  const apply = (s: Session) => {
    setSession(s);
    if (s.me) setMe(s.me);
    if (s.users) { latest.current = { ...latest.current, staff: s.users }; setState(latest.current); }
  };
  const guests = useGuests(state, !!open, stages => {
    const cur = latest.current;
    const next = stages.reduce((s, r) => out.advance(s, r.ids!, r.to!), cur);
    latest.current = { ...next, handled: [...(cur.handled ?? []), ...stages.map(r => r.id)].slice(-500), rev: (cur.rev ?? 0) + 1 };
    setState(latest.current);
  }, !!me && !!session?.primary, () => { authApi('status').then(setSession, () => {}); });
  useEffect(() => applyTheme(state.settings), [state.settings]);
  const tables = state.tables.filter(x => x.active), labels = Object.fromEntries(state.tables.map(x => [x.id, x.label]));

  useEffect(() => { const i = setInterval(() => tick(n => n + 1), 30000); return () => clearInterval(i); }, []);
  useEffect(() => { store.save(state).catch(() => setError('saveFailed')); }, [state]);
  useEffect(() => { document.documentElement.dir = lang === 'ckb' ? 'rtl' : 'ltr'; document.documentElement.lang = ui === 'bad' ? 'kmr-Arab' : ui;
    document.documentElement.classList.toggle('dark', dark); }, [lang, dark, ui]);
  useEffect(() => { if (!error) return; const i = setTimeout(() => setError(''), 3000); return () => clearTimeout(i); }, [error]);

  function run(f: (s: svc.State) => svc.State) {
    try {
      const cur = latest.current, n = qr.rotateClosed(cur, f(cur));
      // stamp who took each new payment
      const payments = n.payments.map(p => (p.by || cur.payments.some(x => x.id === p.id) ? p : { ...p, by: me?.id }));
      latest.current = { ...n, payments, rev: (cur.rev ?? 0) + 1 };
      setState(latest.current); setError(''); return true;
    } catch (e) { setError((e as Error).message); return false; }
  }
  function pick(id: string) {
    if (!move) return setOpen(id);
    const op = move === 'transfer' ? svc.transfer : svc.merge;
    if (run(s => op(s, open, id, me!.id))) { setOpen(id); setMove(''); }
  }

  const pages = !me ? [] : isBoss(me) ? ['map', 'kds', 'finance', 'menu', 'shift', 'receipts', 'data', 'settings']
    : me.role === 'cashier' ? ['map', 'kds', 'finance', 'shift', 'receipts'] : me.role === 'kitchen' ? ['kds'] : ['map', 'kds'];
  const view = pages.includes(page) ? page : pages[0] ?? '';
  const name = (id?: string) => { const x = staff.find(v => v.id === id); return x ? x.name : '-'; };
  const bill = (orderId: string, paymentId?: string, by = me?.id) =>
    setDoc(<Receipt state={state} orderId={orderId} paymentId={paymentId} staff={name(by)} lang={lang} t={t} />);
  const ticket = (k: out.Ticket) => setDoc(<KitchenTicket k={k} t={t} />);
  const props = me && { state, me, staff, lang, t, run };

  const langButton = <button className="btn" onClick={() => setUi(ui === 'ckb' ? 'bad' : ui === 'bad' ? 'en' : 'ckb')}>{{ ckb: 'بادینی', bad: 'English', en: 'سۆرانی' }[ui]}</button>;

  const login = async (pin: string) => { apply(await authApi('login', { pin })); setPin(false); setOpen(''); setMove(''); setAudit(false); };
  const screen = (child: ReactNode) => <div className="min-h-screen p-4">{langButton}{child}</div>;
  if (authError) return screen(<AuthError t={t} retry={refresh} />);
  if (!session) return screen(<p className="p-6">…</p>);
  if (!session.initialized) return screen(<Setup t={t} needsKey={session.needsKey} onSession={apply} />);
  if (!me) return screen(<PinModal lang={langButton} t={t} verify={login} />);
  if (!session.primary) return screen(<NotCashier t={t} canClaim={me.role === 'owner' || me.role === 'manager'} onSession={apply} onLogout={signOut} />);

  return (
    <div className="min-h-screen p-4">
      <header className="mb-4 flex flex-wrap items-center gap-2">
        <h1 className="me-auto text-2xl font-bold">{state.settings?.logo && <img src={state.settings.logo} alt="" className="me-2 inline h-9 rounded" />}{state.settings?.name || (view && t(view))}</h1>
        <button className="btn" onClick={() => setPin(true)}>{t('staff')}{me && `: ${me.name}`}</button>
        {isBoss(me) && <button className="btn" onClick={() => setAudit(!showAudit)}>{t('audit')} ({state.audit.length})</button>}
        {guests.pending !== undefined && (!guests.up || guests.pending > 0) &&
          <span role="status" className="rounded-full border border-amber-600 px-3 py-1 text-sm">{t(guests.up ? 'syncing' : 'notSynced')}{guests.pending > 0 && ` (${guests.pending})`}</span>}
        {langButton}
        <button className="btn" onClick={() => setDark(!dark)} aria-label={t('theme')}>{dark ? <Sun size={20} strokeWidth={1.5} /> : <Moon size={20} strokeWidth={1.5} />}</button>
      </header>
      <nav className="mb-5 flex flex-wrap gap-1 border-b border-slate-500/20">{pages.map(p => <button key={p} className={`min-h-11 border-b-2 px-3 ${view === p ? 'border-teal-600 font-bold' : 'border-transparent opacity-70'}`}
        onClick={() => { setPage(p); setOpen(''); setMove(''); }}><span className="flex items-center gap-2">{(() => { const I = icons[p]; return <I size={20} strokeWidth={1.75} />; })()}{t(p)}</span></button>)}</nav>
      {props && view === 'settings' && <Settings {...props} onSession={apply} print={setDoc} pending={guests.queue.map(q => q.tableId)} />}
      {props && view === 'finance' && <Finance {...props} />}
      {props && view === 'finance' && me!.role === 'owner' && <Payroll key={me!.id} state={state} staffId={me!.id} lang={lang} t={t} run={run} />}
      {props && view === 'menu' && <QrExport tables={tables} url={guests.url} up={guests.up} tokens={state.qrTokens} t={t} onPrint={(node, a4) => { setWide(a4); setDoc(node); }} />}
      {props && view === 'menu' && <CodeLookup state={state} staffId={me!.id} t={t} run={run} up={guests.up} />}
      {props && view === 'menu' && <MenuManager {...props} />}
      {props && view === 'shift' && <ShiftPanel {...props} print={setDoc} />}
      {props && view === 'kds' && <Kds {...props} print={ticket} />}
      {props && view === 'data' && <DataPage {...props} />}
      {view === 'receipts' && [...state.payments].reverse().slice(0, 50).map(p => <button key={p.id} className="btn mb-2 flex w-full justify-between" onClick={() => bill(p.orderId, p.id, p.by)}>
        <span dir="ltr">{new Date(p.at).toLocaleString('en-GB')}</span><span>{t(p.method)}</span><b>{money(p.amount, lang)}</b></button>)}
      {view === 'map' && <>
      {move && <div className="panel mb-3 flex items-center justify-between rounded-xl p-3">
        <b>{t(move)}: {t('pick')}</b><button className="btn" onClick={() => setMove('')}>✕</button></div>}
      {showAudit && isBoss(me) && <ul className="panel mb-4 rounded-xl p-3 text-sm">
        {state.audit.length === 0 && <li>{t('empty')}</li>}
        {[...state.audit].reverse().map(a => <li key={a.id}>{new Date(a.at).toLocaleString('en-GB')} | {name(a.staffId)} | {auditText(a.action, t, id => labels[id] ?? id)} {a.tableId && labels[a.tableId]} {a.itemName} {a.reason}</li>)}
      </ul>}
      <Floor state={state} lang={lang} t={t} pending={guests.queue} onPick={pick}
        onTents={guests.up && isBoss(me) ? () => { setWide(true); setDoc(<QrCards labels={labels} ids={tables.map(x => x.id)} url={guests.url} t={t} />); } : undefined}
        onAdd={isBoss(me) ? () => setPage('settings') : undefined} />
      </>}
      {open && me && !move && <OrderDrawer key={open} tableId={open} state={state} me={me} staff={staff} lang={lang} t={t} run={run}
        onClose={() => setOpen('')} onMove={setMove} onBill={bill}
        extra={<><Requests list={guests.queue.filter(q => q.tableId === open)} state={state} lang={lang} t={t} run={run} staffId={me.id} />
          <div className="flex flex-wrap items-center gap-2"><span>{t('code')}: <b dir="ltr">{state.qrTokens?.[open]}</b></span>
            {guests.up && <button className="btn" onClick={() => setDoc(<QrCards labels={labels} ids={[open]} url={guests.url} tokens={state.qrTokens} t={t} />)}>{t('qrSlip')}</button>}
            <button className="btn" onClick={() => run(s => qr.rotate(s, open, me.id))}>{t('newCode')}</button></div></>}
        onTicket={() => { const n = state.orders.find(o => o.tableId === open && o.status === 'open')?.id;
          const k = out.tickets(state, lang).filter(x => x.orderId === n); if (k.length) setDoc(<>{k.map(x => <KitchenTicket key={x.key} k={x} t={t} />)}</>); else setError('sendFirst'); }} />}
      {doc && <Preview t={t} wide={wide} onClose={() => { setDoc(undefined); setWide(false); }}>{doc}</Preview>}
      {error && <div role="alert" className="fixed inset-x-4 bottom-4 z-40 rounded-xl bg-red-700 p-3 text-center text-white">{t(error)}</div>}
      {pinOpen && <PinModal lang={langButton} t={t} verify={login} onClose={() => setPin(false)} />}
    </div>
  );
}
