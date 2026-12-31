import { ReactNode, useState } from 'react';
import { Printer } from 'lucide-react';
import type { DiningTable } from '../domain/types';
import { QrCards } from './Guests';

interface P { tables: DiningTable[]; url: string; up: boolean; tokens?: Record<string, string>; t: (k: string) => string; onPrint: (doc: ReactNode, a4: boolean) => void }

/** QR sheets are drawn on demand from the table list, so there are no saved files to go stale. */
export function QrExport({ tables, url, up, tokens, t, onPrint }: P) {
  const [table, setTable] = useState(''), [a4, setA4] = useState(true), [withCode, setCode] = useState(false);
  const labels = Object.fromEntries(tables.map(x => [x.id, x.label]));
  const print = () => {
    const ids = table && labels[table] ? [table] : tables.map(x => x.id);
    onPrint(<QrCards ids={ids} labels={labels} url={url} tokens={withCode ? tokens : undefined} columns={a4 && ids.length > 1 ? 2 : 1} t={t} />, a4);
  };
  return <section className="panel mb-4 flex flex-wrap items-center gap-2 rounded-xl p-4">
    <b className="w-full">{t('qrExport')}</b>
    <select className="field panel" aria-label={t('table')} value={table} onChange={e => setTable(e.target.value)}>
      <option value="">{t('all')}</option>{tables.map(x => <option key={x.id} value={x.id}>{t('table')} {x.label}</option>)}</select>
    <select className="field panel" aria-label={t('paper')} value={a4 ? 'a4' : '80'} onChange={e => setA4(e.target.value === 'a4')}>
      <option value="a4">A4</option><option value="80">80mm</option></select>
    <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={withCode} onChange={e => setCode(e.target.checked)} />{t('withCode')}</label>
    <button className="btn flex items-center gap-2 disabled:opacity-40" disabled={!up || !tables.length} onClick={print}><Printer size={16} strokeWidth={1.5} />{t('print')}</button>
    {!up && <span className="text-sm">{t('qrOff')}</span>}
    {withCode && <p className="w-full text-sm opacity-70">{t('codeExpires')}</p>}
  </section>;
}
