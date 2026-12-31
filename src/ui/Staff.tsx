import { useState } from 'react';
import type { Role, Staff } from '../domain/types';
import { State, uid } from '../services/orders';
import { createOwner, preparePin, saveStaff } from '../services/staff';
import { Attribution } from './Branding';

type P = { t: (k: string) => string; run: (f: (s: State) => State) => boolean };
const Pin = ({ value, set, hint }: { value: string; set: (v: string) => void; hint: string }) =>
  <input className="field" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} placeholder={hint} value={value} onChange={e => set(e.target.value.replace(/\D/g, ''))} />;

export function Setup({ t, run }: P) {
  const [name, setName] = useState(''), [pin, setPin] = useState(''), [again, setAgain] = useState(''), [err, setErr] = useState('');
  async function go() {
    if (pin !== again) return setErr('pinMismatch');
    try { const cred = await preparePin([], pin); run(s => createOwner(s, name, cred)); } catch (e) { setErr((e as Error).message); }
  }
  return <div className="panel mx-auto mt-10 grid max-w-sm gap-3 rounded-xl p-5">
    <h1 className="text-xl font-bold">{t('setupTitle')}</h1><p className="opacity-70">{t('pinRule')}</p>
    <input className="field" placeholder={t('name')} value={name} onChange={e => setName(e.target.value)} />
    <Pin value={pin} set={setPin} hint="PIN" /><Pin value={again} set={setAgain} hint={t('pinAgain')} />
    {err && <p role="alert" className="text-red-600">{t(err)}</p>}
    <button className="btn bg-teal-600 text-white" onClick={go}>{t('save')}</button><Attribution />
  </div>;
}

export function StaffPanel({ staff, me, t, run }: P & { staff: Staff[]; me: Staff }) {
  const blank = (): Staff => ({ id: uid(), name: '', role: 'cashier', active: true, pinHash: '', pinSalt: '' });
  const [f, setF] = useState(blank), [pin, setPin] = useState(''), [err, setErr] = useState('');
  const roles: Role[] = me.role === 'owner' ? ['owner', 'manager', 'cashier', 'waiter', 'kitchen'] : ['cashier', 'waiter', 'kitchen'];
  const reset = () => { setF(blank()); setPin(''); setErr(''); };
  async function save() {
    try {
      const next = pin ? { ...f, ...(await preparePin(staff, pin, f.id)) } : f;
      if (run(s => saveStaff(s, me, next))) reset();
    } catch (e) { setErr((e as Error).message); }
  }
  return <section className="panel grid content-start gap-2 rounded-xl p-4 lg:col-span-2"><h2 className="text-lg font-bold">{t('staffTitle')}</h2>
    <div className="flex flex-wrap gap-2">
      <input className="field" placeholder={t('name')} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
      <select className="field panel" value={f.role} onChange={e => setF({ ...f, role: e.target.value as Role })}>{(roles.includes(f.role) ? roles : [f.role]).map(r => <option key={r} value={r}>{t(r)}</option>)}</select>
      <Pin value={pin} set={setPin} hint={t('newPin')} />
      <button className="btn bg-teal-600 text-white" onClick={save}>{t('save')}</button><button className="btn" onClick={reset}>{t('newStaff')}</button>
    </div>
    {err && <p role="alert" className="text-red-600">{t(err)}</p>}
    {staff.map(x => <div key={x.id} className={`flex items-center gap-2 border-b border-slate-500/20 py-1 ${x.active ? '' : 'opacity-50'}`}>
      <span className="flex-1">{x.name} ({t(x.role)})</span>
      <button className="btn" onClick={() => { setF(x); setPin(''); }}>{t('edit')}</button>
      <button className="btn" onClick={() => run(s => saveStaff(s, me, { ...x, active: !x.active }))}>{t(x.active ? 'deactivate' : 'restore')}</button>
    </div>)}
  </section>;
}
