import { hashPin } from '../db/seed';
import type { Staff } from '../domain/types';

// one attempt counter for every PIN prompt, kept across reloads
const KEY = 'cafe-pinlock';
let memory = { fails: 0, until: 0 };
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? memory; } catch { return memory; } };
const write = (v: typeof memory) => { memory = v; try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* memory only */ } };

export async function findByPin(staff: Staff[], pin: string): Promise<Staff | undefined> {
  const lock = read();
  if (Date.now() < lock.until) throw new Error('locked');
  for (const s of staff) if (s.active && (await hashPin(pin, s.pinSalt)) === s.pinHash) { write({ fails: 0, until: 0 }); return s; }
  const fails = read().fails + 1;
  write(fails >= 5 ? { fails: 0, until: Date.now() + 30_000 } : { fails, until: 0 });
  return undefined;
}
