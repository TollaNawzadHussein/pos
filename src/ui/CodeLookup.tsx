import { useState } from 'react';
import type { State } from '../services/orders';
import { lookupCode, rotate } from '../services/qr';

export function CodeLookup({ state, staffId, t, run, up }: { state: State; staffId: string; up: boolean; t: (k: string) => string; run: (f: (s: State) => State) => boolean }) {
  const [label, setLabel] = useState(''), [code, setCode] = useState('');
  const r = label || code ? lookupCode(state, label.trim(), code.trim()) : undefined;
  return <section className="panel mb-4 flex flex-wrap items-center gap-2 rounded-xl p-4">
    <b className="w-full">{t('lookup')}</b>
    <input className="field w-28" placeholder={t('table')} value={label} onChange={e => setLabel(e.target.value)} />
    <input className="field w-32" dir="ltr" maxLength={6} placeholder={t('code')} value={code} onChange={e => setCode(e.target.value)} />
    {r && <span>{t(up ? r.why : 'qrOff')}</span>}
    {r?.table && <button className="btn" onClick={() => run(s => rotate(s, r.table!.id, staffId))}>{t('newCode')}: {r.table.label}</button>}
  </section>;
}
