import type { Category, DiningTable, MenuItem, Modifier, Name, Station, Zone } from '../domain/types.js';

const n = (ckb: string, en: string): Name => ({ ckb, en });

export const zones: Zone[] = [
  { id: 'z-in', name: n('ناوەوە', 'Indoor'), sort: 1 },
  { id: 'z-fam', name: n('خێزانی', 'Family'), sort: 2 },
  { id: 'z-out', name: n('دەرەوە', 'Terrace'), sort: 3 },
  { id: 'z-vip', name: n('VIP', 'VIP'), sort: 4 },
];

export const tables: DiningTable[] = Array.from({ length: 20 }, (_, i) => ({
  id: `t${i + 1}`, label: String(i + 1), active: true,
  zoneId: i < 8 ? 'z-in' : i < 14 ? 'z-fam' : i < 18 ? 'z-out' : 'z-vip',
  seats: i >= 8 && i < 14 ? 6 : 4,
}));

export const categories: Category[] = [
  { id: 'coffee', name: n('قاوە', 'Coffee'), sort: 1 },
  { id: 'dessert', name: n('کرێپ و شیرینی', 'Crêpes & Desserts'), sort: 2 },
  { id: 'meal', name: n('خواردن', 'Meals'), sort: 3 },
  { id: 'cold', name: n('خواردنەوەی سارد', 'Cold Drinks'), sort: 4 },
];

const item = (id: string, categoryId: string, ckb: string, en: string, price: number, station: Station): MenuItem =>
  ({ id, categoryId, name: n(ckb, en), price, station, inStock: true });

// Sample prices in IQD: replace with the real menu.
export const menu: MenuItem[] = [
  item('espresso', 'coffee', 'ئێسپرێسۆ', 'Espresso', 2500, 'bar'),
  item('latte', 'coffee', 'لاتێ', 'Latte', 4000, 'bar'),
  item('turkish', 'coffee', 'قاوەی تورکی', 'Turkish Coffee', 3000, 'bar'),
  item('crepe', 'dessert', 'کرێپی نوتێلا', 'Nutella Crêpe', 5500, 'kitchen'),
  item('cake', 'dessert', 'کێکی پەنیر', 'Cheesecake', 5000, 'kitchen'),
  item('burger', 'meal', 'بەرگری گۆشت', 'Beef Burger', 7500, 'kitchen'),
  item('club', 'meal', 'کلەب ساندویچ', 'Club Sandwich', 6500, 'kitchen'),
  item('water', 'cold', 'ئاو', 'Water', 500, 'bar'),
  item('lemon', 'cold', 'لیمۆنادە', 'Lemonade', 3500, 'bar'),
];

export const modifiers: Modifier[] = [
  { id: 'less-bitter', name: n('تاڵی کەمتر', 'Less bitter'), price: 0 },
  { id: 'no-sugar', name: n('بێ شەکر', 'No sugar'), price: 0 },
  { id: 'extra-sauce', name: n('سۆسی زیادە', 'Extra sauce'), price: 500 },
];

const hex = (b: ArrayBuffer | Uint8Array) =>
  Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');

export async function hashPin(pin: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 210_000 }, key, 256));
}

