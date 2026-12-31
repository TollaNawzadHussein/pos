import { hashPin } from '../db/seed.js';
import { isBoss, Role, Staff } from '../domain/types.js';
import { State, uid } from './orders.js';

const log = (s: State, staffId: string, action: string): State =>
  ({ ...s, audit: [...s.audit, { id: uid(), at: new Date().toISOString(), staffId, action }] });

/** Validates a new PIN and returns only its salted hash. */
export async function preparePin(staff: Staff[], pin: string, exceptId = '') {
  if (!/^\d{6}$/.test(pin) || /^(\d)\1{5}$/.test(pin) || ['123456', '654321', '123123', '112233'].includes(pin)) throw new Error('weakPin');
  for (const s of staff) if (s.active && s.id !== exceptId && (await hashPin(pin, s.pinSalt)) === s.pinHash) throw new Error('pinTaken');
  const pinSalt = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
  return { pinSalt, pinHash: await hashPin(pin, pinSalt) };
}

export function createOwner(s: State, name: string, cred: { pinSalt: string; pinHash: string }): State {
  if (s.staff?.length) throw new Error('needManager');
  if (!name.trim()) throw new Error('needName');
  const owner: Staff = { id: uid(), name: name.trim(), role: 'owner', active: true, ...cred };
  return log({ ...s, staff: [owner] }, owner.id, 'staff owner created');
}

const mayManage = (actor: Staff, role: Role) => actor.role === 'owner' || (isBoss(actor) && role !== 'owner' && role !== 'manager');

export function saveStaff(s: State, actor: Staff, next: Staff): State {
  const list = s.staff ?? [], old = list.find(x => x.id === next.id);
  const self = actor.id === next.id && old?.role === next.role && next.active;
  if (!self && (!mayManage(actor, next.role) || (old && !mayManage(actor, old.role)))) throw new Error('needOwner');
  if (!next.name.trim()) throw new Error('needName');
  if (!next.pinHash) throw new Error('weakPin');
  const all = old ? list.map(x => (x.id === next.id ? next : x)) : [...list, next];
  if (!all.some(x => x.role === 'owner' && x.active)) throw new Error('lastOwner');
  const what = !old ? 'added' : old.pinHash !== next.pinHash ? 'PIN changed' : next.active ? 'edited' : 'deactivated';
  return log({ ...s, staff: all }, actor.id, `staff ${what}: ${next.name.trim()} (${next.role})`);
}
