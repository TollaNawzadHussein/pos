import { useState } from 'react';
import { Archive, CheckCircle2, Plus, TriangleAlert } from 'lucide-react';
import { tables as seedTables, zones } from '../db/seed';
import type { DiningTable, Lang, Staff } from '../domain/types';
import { State, uid } from '../services/orders';
import { backup } from '../services/output';
import { addVenue, venues, switchVenue } from '../services/store';
import { health, saveTable, wipe } from '../services/venue';
import { Attribution } from './Branding';
import { compress } from './image';
import { deviceId, Session } from '../services/auth';
import { ReceiptSettings } from './ReceiptSettings';
import { StaffPanel } from './Staff';
import { ACCENTS, look, PRESETS } from './theme';

interface P { state: State; me: Staff; staff: Staff[]; lang: Lang; t: (k: string) => string; run: (f: (s: State) => State) => boolean; pending: string[]; onSession: (s: Session) => void; print: (n: React.ReactNode) => void }

export function Settings({ state, me, staff, lang, t, run, pending, print, onSession }: P) {
  const s = state.settings ?? { name: '', note: '' }, l = look(state.settings);
  const set = (p: object) => run(x => ({ ...x, settings: { name: '', note: '', ...x.settings, ...p } }));
  const setLook = (p: object) => set({ look: { ...l, ...p } });
  const [venue, setVenue] = useState(''), [word, setWord] = useState(''), [keep, setKeep] = useState(true), [resetTables, setReset] = useState(false);
  const [report, setReport] = useState<[string, boolean][]>();
  const blank = (): DiningTable => ({ id: uid(), zoneId: zones[0].id, label: '', seats: 4, active: true });
  const [f, setF] = useState(blank);
  const list = venues();
  const upload = (max: number, done: (v: string) => void) => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (file) try { done(await compress(file, max)); } catch { e.target.value = ''; } };
  const slider = (k: 'dim' | 'blur' | 'card', min: number, max: number) => <label className="flex items-center gap-2">
    <span className="w-32">{t(k)}</span><input type="range" className="h-11 flex-1" min={min} max={max} value={l[k]} onChange={e => setLook({ [k]: +e.target.value })} /><span>{l[k]}</span></label>;
  async function check() {
    const css = Array.from(document.styleSheets).some(sh => { try { return Array.from(sh.cssRules).some(r => r.cssText.startsWith('@media print') && r.cssText.includes('print-root')); } catch { return false; } });
    const rows = health(state, staff, css);
    try {
      // every entry the server holds must still exist here, unchanged
      const r = await fetch('/api/staff/audit-list', { method: 'POST', headers: { 'x-pos': '1', 'x-device': deviceId() }, body: '{}' });
      if (!r.ok) throw new Error('audit');
      const mine = new Map(state.audit.map(a => [a.id, JSON.stringify(a)]));
      rows.push(['hAudit', ((await r.json()).entries as { id: string; venue?: string }[]).filter(e => e.venue === state.venueId).every(({ venue: _, ...e }) => mine.get(e.id) === JSON.stringify(e))]);
    } catch { rows.push(['hAudit', false]); }
    setReport(rows);
  }
  function doWipe() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([backup(state)], { type: 'application/json' })); a.download = 'before-wipe.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    if (run(x => wipe(x, me, keep, resetTables ? seedTables : undefined))) setWord('');
  }
  return <div className="grid gap-4 lg:grid-cols-2">
    <StaffPanel staff={staff} me={me} t={t} onSession={onSession} />
    <ReceiptSettings state={state} me={me} lang={lang} t={t} run={run} print={print} />
    <section className="panel grid gap-3 rounded-2xl p-4"><h2 className="text-lg font-bold">{t('appearance')}</h2>
      <label>{t('logo')} <input type="file" accept="image/*" onChange={upload(240, logo => set({ logo }))} /></label>
      <label>{t('background')} <input type="file" accept="image/*" onChange={upload(1600, image => setLook({ image }))} /></label>
      <div className="flex gap-2">{PRESETS.map((p, i) => <button key={i} aria-label={`${t('background')} ${i + 1}`} className="btn h-12 w-16" style={{ background: p }} onClick={() => setLook({ image: undefined, preset: i })} />)}</div>
      {slider('dim', 75, 95)}{slider('blur', 0, 20)}{slider('card', 85, 100)}
      <div className="flex gap-2">{ACCENTS.map(c => <button key={c} aria-label={c} aria-pressed={l.accent === c} className={`btn ${l.accent === c ? 'ring-4' : ''}`} style={{ background: c }} onClick={() => setLook({ accent: c })} />)}</div>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={!!s.taxOn} onChange={e => set({ taxOn: e.target.checked })} />{t('taxOn')}
        <input className="field w-24" type="number" min={0} max={100} value={(s.taxBp ?? 0) / 100} onChange={e => set({ taxBp: Math.round(Math.max(0, Math.min(100, +e.target.value)) * 100) })} />%</label>
      <button className="btn" onClick={() => set({ look: undefined, logo: undefined })}>{t('resetLook')}</button>
    </section>

    <section className="panel grid content-start gap-2 rounded-2xl p-4"><h2 className="text-lg font-bold">{t('tables')}</h2>
      <div className="flex flex-wrap gap-2">
        <input className="field w-24" placeholder={t('name')} value={f.label} onChange={e => setF({ ...f, label: e.target.value })} />
        <select className="field panel" value={f.zoneId} onChange={e => setF({ ...f, zoneId: e.target.value })}>{zones.map(z => <option key={z.id} value={z.id}>{z.name[lang]}</option>)}</select>
        <input className="field w-20" type="number" min={1} aria-label={t('seats')} value={f.seats} onChange={e => setF({ ...f, seats: +e.target.value })} />
        <button className="btn bg-teal-600 text-white" aria-label={t('save')} onClick={() => run(x => saveTable(x, me, f, pending)) && setF(blank())}><Plus strokeWidth={1.75} /></button>
      </div>
      {state.tables.map(x => <div key={x.id} className={`flex items-center gap-2 ${x.active ? '' : 'opacity-50'}`}>
        <button className="btn flex-1 text-start" onClick={() => setF(x)}>{x.label}، {zones.find(z => z.id === x.zoneId)?.name[lang]}، {x.seats} {t('seats')}</button>
        <button className="btn" aria-label={t(x.active ? 'archive' : 'restore')} onClick={() => run(y => saveTable(y, me, { ...x, active: !x.active }, pending))}>
          {x.active ? <Archive strokeWidth={1.5} /> : t('restore')}</button></div>)}
    </section>

    <section className="panel grid content-start gap-2 rounded-2xl p-4"><h2 className="text-lg font-bold">{t('venues')}</h2>
      {list.all.map(v => <button key={v.id} className={`btn ${v.id === list.current ? 'bg-teal-600 text-white' : ''}`}
        onClick={() => v.id !== list.current && !pending.length && switchVenue(v.id, state)}>{v.name}</button>)}
      <input className="field" placeholder={t('newVenue')} value={venue} onChange={e => setVenue(e.target.value)} />
      <button className="btn" disabled={!venue.trim() || pending.length > 0} onClick={() => addVenue(venue.trim(), state)}>{t('newVenue')}</button>
      <hr className="opacity-30" /><p>{t('wipeInfo')}</p>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} />{t('keepMenu')}</label>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={resetTables} onChange={e => setReset(e.target.checked)} />{t('resetTables')}</label>
      <input className="field" dir="ltr" placeholder="WIPE" value={word} onChange={e => setWord(e.target.value)} />
      <button className="btn bg-red-700 text-white disabled:opacity-40" disabled={word !== 'WIPE'} onClick={doWipe}>{t('wipe')}</button>
    </section>

    <section className="panel grid content-start gap-2 rounded-2xl p-4"><h2 className="text-lg font-bold">{t('health')}</h2>
      <button className="btn" onClick={check}>{t('runCheck')}</button>
      {report?.map(([k, ok]) => <p key={k} className="flex items-center gap-2">{ok ? <CheckCircle2 className="text-emerald-500" strokeWidth={1.75} /> : <TriangleAlert className="text-amber-500" strokeWidth={1.75} />}{t(k)}</p>)}
      <Attribution />
    </section>
  </div>;
}
