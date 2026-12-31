import { useState } from 'react';
import { Lock } from 'lucide-react';
import type { Lang } from '../domain/types';
import { ledger, localDay } from '../services/manage';
import { State, uid } from '../services/orders';
import { Pay, seal, unseal } from '../services/vault';
import { money } from './i18n';

export function Payroll({ state, staffId, lang, t, run }: { state: State; staffId: string; lang: Lang; t: (k: string) => string; run: (f: (s: State) => State) => boolean }) {
  const [pass, setPass] = useState(''), [list, setList] = useState<Pay[]>(), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const blank = (): Pay => ({ id: uid(), date: localDay(new Date().toISOString()), kind: 'salary', person: '', amount: 0 });
  const [f, setF] = useState(blank);
  async function task(fn: () => Promise<void>) {
    if (busy) return; setBusy(true); setErr('');
    try { await fn(); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }
  const store = (next: Pay[]) => task(async () => {
    const vault = await seal(next, pass);
    if (run(s => ({ ...s, vault, audit: [...s.audit, { id: uid(), at: new Date().toISOString(), staffId, action: 'payroll updated' }] }))) { setList(next); setF(blank()); }
  });
  const net = ledger(state, '', '').net - (list ?? []).reduce((a, p) => a + p.amount, 0);
  return <section className="panel mt-6 grid gap-2 rounded-xl p-4">
    <h2 className="flex items-center gap-2 font-bold"><Lock size={18} strokeWidth={1.5} />{t('payroll')}</h2>
    {err && <p role="alert" className="text-red-600">{t(err)}</p>}
    {!list ? <div className="flex flex-wrap gap-2">
      <input className="field" type="password" placeholder={t('passphrase')} value={pass} onChange={e => setPass(e.target.value)} />
      <button className="btn" disabled={busy} onClick={() => task(async () => {
        if (state.vault) setList(await unseal(state.vault, pass)); else { await seal([], pass); setList([]); } })}>{t(state.vault ? 'unlock' : 'createPass')}</button>
      {!state.vault && <p className="w-full text-sm opacity-70">{t('passWarn')}</p>}
    </div> : <>
      <div className="grid gap-2 sm:grid-cols-5">
        <select className="field panel" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value as Pay['kind'] })}>
          {(['salary', 'advance', 'bonus', 'draw'] as const).map(k => <option key={k} value={k}>{t(k)}</option>)}</select>
        <input className="field" placeholder={t('name')} value={f.person} onChange={e => setF({ ...f, person: e.target.value })} />
        <input className="field" type="number" min={1} placeholder={t('amount')} value={f.amount || ''} onChange={e => setF({ ...f, amount: +e.target.value })} />
        <input className="field" type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} />
        <button className="btn bg-teal-600 text-white" disabled={busy} onClick={() => Number.isInteger(f.amount) && f.amount > 0 && f.person.trim() ? store([...list, f]) : setErr('badAmount')}>{t('save')}</button>
      </div>
      {list.map(p => <div key={p.id} className="flex items-center gap-2 border-b border-slate-500/20 py-1">
        <span className="flex-1">{p.date} {t(p.kind)}: {p.person}</span><b>{money(p.amount, lang)}</b>
        <button className="btn" onClick={() => store(list.filter(x => x.id !== p.id))}>{t('remove')}</button></div>)}
      <p className="flex justify-between"><span>{t('netAfterPay')}</span><b dir="ltr">{money(net, lang)}</b></p>
      <button className="btn" onClick={() => { setList(undefined); setPass(''); }}>{t('lockNow')}</button>
    </>}
  </section>;
}
