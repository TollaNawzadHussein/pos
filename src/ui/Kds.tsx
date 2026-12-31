import { useState } from 'react';
import { Printer } from 'lucide-react';
import type { Lang } from '../domain/types';
import type { State } from '../services/orders';
import { advance, Ticket, tickets } from '../services/output';

export function Kds({ state, lang, t, run, print }: { state: State; lang: Lang; t: (k: string) => string;
  run: (f: (s: State) => State) => boolean; print: (k: Ticket) => void }) {
  const [station, setStation] = useState('');
  const next = { new: ['preparing', 'preparingAt'], preparing: ['ready', 'readyAt'], ready: ['served', 'servedAt'] } as const;
  const list = tickets(state, lang).filter(k => !station || k.station === station);
  return <>
    <div className="mb-3 flex gap-2">{['', 'kitchen', 'bar'].map(x =>
      <button key={x} className={`btn ${station === x ? 'bg-teal-600 text-white' : ''}`} onClick={() => setStation(x)}>{t(x || 'all')}</button>)}</div>
    {!list.length && <p>{t('noTickets')}</p>}
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{list.map(k => {
      const age = Math.floor((Date.now() - Date.parse(k.sentAt)) / 60000);
      return <div key={k.key} className={`panel rounded-xl border-4 p-3 ${age >= 15 ? 'border-red-600' : k.stage === 'ready' ? 'border-emerald-600' : 'border-sky-600'}`}>
        <div className="flex justify-between text-2xl font-bold"><span>{t('table')} {k.table}</span><span>{age} {t('min')}</span></div>
        <p className="opacity-70">{k.zone} ({t(k.station)}) {t(k.stage)}</p>
        {k.lines.map(l => <div key={l.id} className={`my-2 text-xl ${l.voided ? 'text-red-500 line-through' : ''}`}><b>{l.qty}× {l.name}</b><p className="text-base">{l.extra}</p></div>)}
        <div className="flex gap-2"><button className="btn flex-1 bg-teal-600 text-white" onClick={() => run(s => advance(s, k.lines.map(l => l.id), next[k.stage][1]))}>{t(next[k.stage][0])}</button>
          <button className="btn" onClick={() => print(k)} aria-label={t('print')}><Printer strokeWidth={1.5} /></button></div>
      </div>;
    })}</div>
  </>;
}
