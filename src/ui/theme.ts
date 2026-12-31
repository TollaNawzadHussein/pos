import type { State } from '../services/orders';
export const ACCENTS = ['#0f766e', '#1d4ed8', '#9a4a2c', '#6d28d9'];
export const PRESETS = ['linear-gradient(160deg,#16212e,#10423f)', 'linear-gradient(160deg,#2b2320,#7a5236)', 'linear-gradient(160deg,#d8d0c3,#9fb4ae)'];
export const look = (s: State['settings']) => ({ dim: 85, blur: 4, card: 94, accent: ACCENTS[0], preset: -1, image: undefined as string | undefined, ...s?.look });
export function applyTheme(s: State['settings']) {
  const l = look(s), v = document.documentElement.style;
  v.setProperty('--bg', l.image?.startsWith('data:image/') ? `url("${l.image}")` : PRESETS[l.preset] ?? 'none');
  v.setProperty('--dim', `${Math.max(75, l.dim)}%`); v.setProperty('--blur', `${l.blur}px`);
  v.setProperty('--card', `${Math.max(85, l.card)}%`);
  v.setProperty('--accent', ACCENTS.includes(l.accent) ? l.accent : ACCENTS[0]);
}
