import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { modifiers } from '../db/seed';
import type { Lang } from '../domain/types';
import type { State } from '../services/orders';
import { tickets } from '../services/output';
import { deviceId } from '../services/auth';
import { BRAND } from './Branding';
import { approve, dismiss, Req } from '../services/qr';

type T = (k: string) => string;
function beep() {
  try { const a = new AudioContext(), o = a.createOscillator(); o.connect(a.destination); o.frequency.value = 880; o.start(); o.stop(a.currentTime + 0.25); o.onended = () => a.close(); } catch { /* no audio */ }
}

/** Publishes menu and table codes to the local server and polls guest requests. */
export function useGuests(state: State, drawerOpen: boolean, onStages: (s: Req[]) => void, enabled: boolean, onDenied: () => void) {
  const denied = useRef(onDenied); denied.current = onDenied;
  const fast = useRef(drawerOpen), apply = useRef(onStages);
  fast.current = drawerOpen; apply.current = onStages;
  const [queue, setQueue] = useState<Req[]>([]), [url, setUrl] = useState(''), [up, setUp] = useState(false), [pending, setPending] = useState<number>();
  const latest = useRef(state), seen = useRef(new Set<string>());
  latest.current = state;
  useEffect(() => {
    let busy = false, stopped = false, timer = 0, sent = '', sentKds = '', sentAt = 0, kdsAt = 0, delay = 15000;
    // remember what the server already has, so a reload does not upload the whole log again
    const mirrorKey = `cafe-mirrored:${latest.current.venueId}`;
    const mirrored = new Set<string>(JSON.parse(localStorage.getItem(mirrorKey) ?? '[]'));
    const call = async (path: string, body: string) => {
      const res = await fetch(`/api/staff/${path}`, { method: 'POST', headers: { 'x-pos': '1', 'x-device': deviceId() }, body });
      // session ended or another browser became the cashier
      if (res.status === 401 || res.status === 409) denied.current();
      if (!res.ok) throw new Error(path);
      return res.json();
    };
    const sync = async () => {
      clearTimeout(timer);
      if (!enabled || busy || stopped || !location.protocol.startsWith('http') || document.hidden) return;
      busy = true;
      const s = latest.current;
      try {
        // menu and tickets are sent when they change, and refreshed now and then in case the server lost them
        const snap = JSON.stringify({ venueId: s.venueId, tables: s.tables.filter(x => x.active).map(x => ({ id: x.id, label: x.label })),
          menu: s.menu.filter(m => !m.archived), categories: s.categories.filter(c => !c.archived), tokens: s.qrTokens,
          look: { name: s.settings?.name,
            brand: BRAND.whiteLabelEnabled ? null : { name: BRAND.name, url: BRAND.whatsapp } } });
        if (snap !== sent || Date.now() - sentAt > 600_000) { await call('publish', snap); sent = snap; sentAt = Date.now(); }
        const kds = JSON.stringify({ venueId: s.venueId, tickets: tickets(s, 'ckb') });
        if (kds !== sentKds || Date.now() - kdsAt > 60_000) { await call('kds', kds); sentKds = kds; kdsAt = Date.now(); }
        const fresh = s.audit.filter(a => !mirrored.has(a.id)).slice(0, 200);
        if (fresh.length) { await call('audit', JSON.stringify({ entries: fresh.map(a => ({ ...a, venue: s.venueId })) })); fresh.forEach(a => mirrored.add(a.id)); localStorage.setItem(mirrorKey, JSON.stringify([...mirrored])); }
        setPending(s.audit.filter(a => !mirrored.has(a.id)).length);
        const j: { queue: Req[]; url: string } = await call('poll', JSON.stringify({ handled: s.handled }));
        const stages = j.queue.filter(q => q.kind === 'stage' && !s.handled?.includes(q.id));
        if (stages.length) apply.current(stages);
        const asks = j.queue.filter(q => q.kind !== 'stage');
        if (asks.some(q => !seen.current.has(q.id))) beep();
        asks.forEach(q => seen.current.add(q.id));
        setQueue(asks); setUrl(j.url); setUp(true);
        delay = asks.length || fast.current ? 5000 : tickets(s, 'ckb').length ? 8000 : 15000;
      } catch { setUp(false); setPending(latest.current.audit.filter(a => !mirrored.has(a.id)).length); delay = Math.min(delay * 2, 60000); }
      busy = false;
      if (!stopped) timer = window.setTimeout(sync, delay);
    };
    document.addEventListener('visibilitychange', sync);
    sync(); return () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', sync); };
  }, [enabled]);
  return { queue: queue.filter(q => !state.handled?.includes(q.id) && state.qrTokens?.[q.tableId] === q.token), url, up, pending };
}

export function Requests({ list, state, lang, t, run, staffId }: { list: Req[]; state: State; lang: Lang; t: T; staffId: string; run: (f: (s: State) => State) => boolean }) {
  const [edit, setEdit] = useState<Record<string, number>>({}), [reason, setReason] = useState('');
  return <>{list.map(r => {
    const qty = r.lines.map((l, i) => edit[r.id + i] ?? l.qty);
    return <div key={r.id} className="rounded-xl border-2 border-fuchsia-500 p-3">
      <b>{t(r.kind === 'call' ? 'waiterCall' : 'guestOrder')}</b>
      {r.lines.map((l, i) => <div key={i} className="flex items-center gap-2 py-1">
        <span className="flex-1">{state.menu.find(m => m.id === l.itemId)?.name[lang]} <small>{[...modifiers.filter(m => l.mods.includes(m.id)).map(m => m.name[lang]), l.note].filter(Boolean).join(' + ')}</small></span>
        <input className="field w-16" type="number" min={0} max={10} value={qty[i]} onChange={e => setEdit({ ...edit, [r.id + i]: Math.max(0, Math.min(10, Math.floor(+e.target.value))) })} />
      </div>)}
      {r.kind === 'call' ? <button className="btn" onClick={() => run(s => dismiss(s, r, staffId))}>{t('answered')}</button> : <>
        <div className="my-2 flex gap-2"><button className="btn bg-teal-600 text-white" onClick={() => run(s => approve(s, r, qty, staffId, false))}>{t('approve')}</button>
          <button className="btn bg-sky-600 text-white" onClick={() => run(s => approve(s, r, qty, staffId, true))}>{t('approveSend')}</button></div>
        <div className="flex gap-2"><input className="field flex-1" placeholder={t('reason')} value={reason} onChange={e => setReason(e.target.value)} />
          <button className="btn text-red-500" onClick={() => run(s => dismiss(s, r, staffId, reason)) && setReason('')}>{t('reject')}</button></div></>}
    </div>;
  })}</>;
}

/** Printed tent: table only. Session slip: includes the current code. */
export function QrCards({ ids, url, tokens, t, labels, columns }: { columns?: 1 | 2; labels: Record<string, string>; ids: string[]; url: string; tokens?: Record<string, string>; t: T }) {
  const [img, setImg] = useState<Record<string, string>>({});
  const link = (id: string) => `${url}/t?table=${id}${tokens ? `#${tokens[id]}` : ''}`;
  useEffect(() => { Promise.all(ids.map(async id => [id, await QRCode.toDataURL(link(id), { margin: 1, width: 300 })])).then(x => setImg(Object.fromEntries(x))); }, [url, ids.join()]);
  return <div className={(columns ?? (ids.length > 1 ? 2 : 1)) === 2 ? 'grid grid-cols-2 gap-4' : 'grid gap-4'}>{ids.map(id => <div key={id} className="break-inside-avoid border border-dashed border-black p-3 text-center">
    <h2 className="text-2xl font-bold">{t('table')} {labels[id]}</h2>
    <img src={img[id]} alt="" className="mx-auto w-48" /><p>{t(tokens ? 'scanNow' : 'scanAsk')}</p>{tokens && <p dir="ltr" className="text-lg font-bold tracking-widest">{tokens[id]}</p>}
  </div>)}</div>;
}
