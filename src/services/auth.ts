import type { Staff } from '../domain/types';

export interface Session { initialized: boolean; needsKey?: boolean; venue?: string; me?: string; users?: Staff[]; primary?: boolean }
export function deviceId() {
  let id = localStorage.getItem('cafe-device'); // only names this browser; grants nothing by itself
  if (!id) { id = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`; localStorage.setItem('cafe-device', id); }
  return id;
}
/** Any failure throws. A network or storage error must never look like "no owner yet". */
export async function authApi<T = Session>(route: string, body: object = {}): Promise<T> {
  let res: Response, data: any;
  try {
    res = await fetch(`/api/auth/${route}`, { method: 'POST', cache: 'no-store', credentials: 'same-origin', headers: { 'x-pos': '1' }, body: JSON.stringify({ device: deviceId(), ...body }) });
    data = await res.json();
  } catch { throw new Error('storeDown'); }
  if (!res.ok) throw new Error(res.status >= 500 ? 'storeDown' : data?.error ?? 'storeDown');
  if (route === 'status' && typeof data?.initialized !== 'boolean') throw new Error('storeDown');
  return data as T;
}
