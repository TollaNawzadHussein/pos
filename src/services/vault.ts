/** Payroll is stored only as ciphertext. Without the owner passphrase it cannot be read, even from dev tools. */
export interface Pay { id: string; date: string; kind: 'salary' | 'advance' | 'bonus' | 'draw'; person: string; amount: number }
export interface Vault { salt: string; iv: string; data: string }
const b64 = (b: Uint8Array) => btoa(Array.from(b, c => String.fromCharCode(c)).join(''));
const bytes = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function key(pass: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: 600_000 }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function seal(list: Pay[], pass: string): Promise<Vault> {
  if (pass.length < 8) throw new Error('shortPass');
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pass, salt), new TextEncoder().encode(JSON.stringify(list)));
  return { salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(data)) };
}
export async function unseal(v: Vault, pass: string): Promise<Pay[]> {
  try {
    const out = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(v.iv) }, await key(pass, bytes(v.salt)), bytes(v.data));
    return JSON.parse(new TextDecoder().decode(out));
  } catch { throw new Error('wrongPass'); }
}
