import { useState } from 'react';
import type { Role, Staff } from '../domain/types';
import { authApi, Session } from '../services/auth';
import { uid } from '../services/orders';
import { Attribution } from './Branding';

type P = { t: (k: string) => string };
const Pin = ({ value, set, hint }: { value: string; set: (v: string) => void; hint: string }) =>
  <input className="field" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} placeholder={hint} value={value} onChange={e => set(e.target.value.replace(/\D/g, ''))} />;

export function Setup({ t, needsKey, onSession }: { t: P['t']; needsKey?: boolean; onSession: (s: Session) => void }) {
  const [name, setName] = useState(''), [pin, setPin] = useState(''), [again, setAgain] = useState(''), [setupKey, setKey] = useState(''), [err, setErr] = useState('');
  async function go() {
    if (pin !== again) return setErr('pinMismatch');
    try { onSession(await authApi('setup', { name, pin, setupKey })); } catch (e) {
      // someone else finished setup first: switch to the sign-in screen
      if ((e as Error).message === 'alreadySetUp') onSession({ initialized: true }); else setErr((e as Error).message);
    }
  }
  return <div className="panel mx-auto mt-10 grid max-w-sm gap-3 rounded-xl p-5">
    <h1 className="text-xl font-bold">{t('setupTitle')}</h1><p className="opacity-70">{t('pinRule')}</p>
    <input className="field" placeholder={t('name')} value={name} onChange={e => setName(e.target.value)} />
    <Pin value={pin} set={setPin} hint="PIN" /><Pin value={again} set={setAgain} hint={t('pinAgain')} />
    {needsKey && <input className="field" type="password" dir="ltr" autoComplete="off" placeholder="STAFF_KEY" value={setupKey} onChange={e => setKey(e.target.value.trim())} />}
    {err && <p role="alert" className="text-red-600">{t(err)}</p>}
    <button className="btn bg-teal-600 text-white" onClick={go}>{t('save')}</button><Attribution />
  </div>;
}

export function StaffPanel({ staff, me, t, onSession }: { t: P['t']; staff: Staff[]; me: Staff; onSession: (s: Session) => void }) {
  const blank = (): Staff => ({ id: uid(), name: '', role: 'cashier', active: true, pinHash: '', pinSalt: '' });
  const [f, setF] = useState(blank), [pin, setPin] = useState(''), [err, setErr] = useState('');
  const roles: Role[] = me.role === 'owner' ? ['owner', 'manager', 'cashier', 'waiter', 'kitchen'] : ['cashier', 'waiter', 'kitchen'];
  const reset = () => { setF(blank()); setPin(''); setErr(''); };
  async function send(user: Staff, newPin = '') {
    try { onSession(await authApi('user', { user, pin: newPin })); reset(); } catch (e) { setErr((e as Error).message); }
  }
  return <section className="panel grid content-start gap-2 rounded-xl p-4 lg:col-span-2"><h2 className="text-lg font-bold">{t('staffTitle')}</h2>
    <div className="flex flex-wrap gap-2">
      <input className="field" placeholder={t('name')} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
      <select className="field panel" value={f.role} onChange={e => setF({ ...f, role: e.target.value as Role })}>{(roles.includes(f.role) ? roles : [f.role]).map(r => <option key={r} value={r}>{t(r)}</option>)}</select>
      <Pin value={pin} set={setPin} hint={t('newPin')} />
      <button className="btn bg-teal-600 text-white" onClick={() => send(f, pin)}>{t('save')}</button><button className="btn" onClick={reset}>{t('newStaff')}</button>
    </div>
    {err && <p role="alert" className="text-red-600">{t(err)}</p>}
    {staff.map(x => <div key={x.id} className={`flex items-center gap-2 border-b border-slate-500/20 py-1 ${x.active ? '' : 'opacity-50'}`}>
      <span className="flex-1">{x.name} ({t(x.role)})</span>
      <button className="btn" onClick={() => { setF(x); setPin(''); }}>{t('edit')}</button>
      <button className="btn" onClick={() => send({ ...x, active: !x.active })}>{t(x.active ? 'deactivate' : 'restore')}</button>
    </div>)}
  </section>;
}
