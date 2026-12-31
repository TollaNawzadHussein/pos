import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { findByPin } from '../services/pin';
import { Attribution } from './Branding';
import type { Staff } from '../domain/types';

export function PinModal({ lang, staff, t, onOk, onClose }: { lang?: React.ReactNode; staff: Staff[]; t: (k: string) => string; onOk: (s: Staff) => void; onClose?: () => void }) {
  const [pin, setPin] = useState(''), [err, setErr] = useState('');
  const busy = useRef(false);
  async function press(k: string) {
    if (busy.current) return;
    if (k === '⌫') return setPin(pin.slice(0, -1));
    const p = pin + k; setPin(p); setErr('');
    if (p.length < 6) return;
    busy.current = true;
    try {
      const s = await findByPin(staff, p);
      if (s) return onOk(s);
      setErr('wrongPin');
    } catch (e) { setErr((e as Error).message); }
    finally { busy.current = false; setPin(''); }
  }
  return (
    <div className="fixed inset-0 z-30 grid place-items-center bg-black/60 p-4">
      <div className="panel w-72 rounded-2xl p-5 text-center">
        <h2 className="text-lg font-bold">{t('enterPin')}</h2>
        <div className="my-3 h-8 text-3xl tracking-widest" aria-live="polite">{'●'.repeat(pin.length)}</div>
        <p className="h-6 text-red-500">{err && t(err)}</p>
        <div dir="ltr" className="grid grid-cols-3 gap-2">
          {['1','2','3','4','5','6','7','8','9','','0','⌫'].map((k, i) =>
            k ? <button key={i} className="btn text-xl" onClick={() => press(k)}>{k}</button> : <span key={i} />)}
        </div>
        {onClose && <button className="btn mt-3 w-full" onClick={onClose}><X className="mx-auto" strokeWidth={1.5} /></button>}
        {lang && <div className="mt-2">{lang}</div>}
        <Attribution />
      </div>
    </div>
  );
}
