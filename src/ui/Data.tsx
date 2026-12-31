import { useState } from 'react';
import type { Staff } from '../domain/types';
import * as m from '../services/manage';
import type { State } from '../services/orders';
import * as out from '../services/output';
import { signed } from './Branding';

const download = (name: string, text: string, type: string) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

export function DataPage({ state, me, t, run }: { state: State; me: Staff; t: (k: string) => string; run: (f: (s: State) => State) => boolean }) {
  const [incoming, setIn] = useState<State>(), [sure, setSure] = useState(false), [err, setErr] = useState('');
  const save = () => download(`cafe-backup-${m.localDay(new Date().toISOString())}.json`, out.backup(state), 'application/json');
  return <div className="grid gap-3">
    <label className="panel rounded-xl p-3">{t('staffKey')} <small>{t('venueId')}: <bdi dir="ltr">{state.venueId}</bdi></small>
      <input className="field w-full" type="password" autoComplete="off" defaultValue={localStorage.getItem('cafe-staff-key') ?? ''} onChange={e => localStorage.setItem('cafe-staff-key', e.target.value.trim())} /></label>
    <div className="flex flex-wrap gap-2">
      <button className="btn bg-teal-600 text-white" onClick={() => { save(); run(x => ({ ...x, backupRev: (x.rev ?? 0) + 1 })); }}>{t('exportJson')}</button>
      <button className="btn" onClick={() => download('sales.csv', signed(out.salesCsv(state)), 'text/csv')}>{t('salesCsv')}</button>
      <button className="btn" onClick={() => download('expenses.csv', signed(m.toCsv(state.expenses)), 'text/csv')}>{t('expensesCsv')}</button>
    </div>
    <label className="panel rounded-xl p-3">{t('restoreFile')} <input type="file" accept=".json" onChange={async e => {
      const f = e.target.files?.[0]; e.target.value = ''; setIn(undefined); setSure(false); setErr('');
      if (f) try { setIn(out.parseBackup(await f.text())); } catch (x) { setErr((x as Error).message); } }} /></label>
    {err && <p role="alert" className="text-red-500">{t(err)}</p>}
    {incoming && <div className="panel rounded-xl p-3">
      <table className="w-full text-center"><thead><tr><th /><th>{t('nowCount')}</th><th>{t('fileCount')}</th></tr></thead>
        <tbody>{out.counts(incoming).map(([k, n], i) => <tr key={k}><td>{t(k)}</td><td>{out.counts(state)[i][1]}</td><td>{n}</td></tr>)}</tbody></table>
      <label className="my-2 flex gap-2"><input type="checkbox" checked={sure} onChange={e => setSure(e.target.checked)} />{t('overwrite')}</label>
      <button className="btn bg-red-600 text-white disabled:opacity-40" disabled={!sure}
        onClick={() => { save(); if (run(x => out.restore(x, incoming, me.id))) setIn(undefined); }}>{t('restore')}</button>
    </div>}
  </div>;
}
