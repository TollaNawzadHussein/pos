import { useState } from 'react';
import type { Session } from '../services/auth';
import { authApi } from '../services/auth';

type T = (k: string) => string;
/** Shown when the account service cannot be reached: never the setup form. */
export const AuthError = ({ t, retry }: { t: T; retry: () => void }) =>
  <div role="alert" className="panel mx-auto mt-10 grid max-w-sm gap-3 rounded-xl p-5"><p>{t('storeDown')}</p><button className="btn" onClick={retry}>{t('retry')}</button></div>;

export function NotCashier({ t, canClaim, onSession, onLogout }: { t: T; canClaim: boolean; onSession: (s: Session) => void; onLogout: () => void }) {
  const [sure, setSure] = useState(false), [err, setErr] = useState('');
  return <div className="panel mx-auto mt-10 grid max-w-sm gap-3 rounded-xl p-5">
    <h1 className="text-xl font-bold">{t('notCashier')}</h1><p>{t('notCashierInfo')}</p>
    {err && <p role="alert" className="text-red-600">{t(err)}</p>}
    {canClaim && <button className="btn" onClick={async () => {
      if (!sure) return setSure(true);
      try { onSession(await authApi('claim')); } catch (e) { setErr((e as Error).message); }
    }}>{t(sure ? 'sure' : 'useDevice')}</button>}
    <button className="btn" onClick={onLogout}>{t('close')}</button>
  </div>;
}
