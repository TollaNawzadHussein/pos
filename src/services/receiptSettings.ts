import { isBoss, Staff } from '../domain/types';
import { State, uid } from './orders';

export type CodeMode = 'none' | 'code' | 'barcode' | 'qr';
export interface ReceiptFields { name: string; branch: string; address1: string; address2: string; phone: string; note: string; template: 'standard' | 'compact'; codeMode: CodeMode }
const LIMITS = { name: 40, branch: 40, address1: 60, address2: 60, phone: 30, note: 160 } as const;

export const receiptFields = (s: State['settings']): ReceiptFields => ({ name: s?.name ?? '', branch: s?.branch ?? '', address1: s?.address1 ?? '', address2: s?.address2 ?? '',
  phone: s?.phone ?? '', note: s?.note ?? '', template: s?.template ?? 'standard', codeMode: s?.codeMode ?? 'code' });

/** Only the listed text and layout fields can change here. Orders, totals and logs are not touched. */
export function saveReceipt(s: State, me: Staff, input: ReceiptFields): State {
  if (!isBoss(me)) throw new Error('needManager');
  const text = Object.fromEntries(Object.entries(LIMITS).map(([k, max]) => [k, String(input[k as keyof typeof LIMITS] ?? '').trim().slice(0, max)])) as Record<keyof typeof LIMITS, string>;
  const template = input.template === 'compact' ? 'compact' as const : 'standard' as const;
  const codeMode: CodeMode = (['none', 'code', 'barcode', 'qr'] as const).includes(input.codeMode) ? input.codeMode : 'code';
  return { ...s, settings: { ...s.settings, ...text, template, codeMode },
    audit: [...s.audit, { id: uid(), at: new Date().toISOString(), staffId: me.id, action: 'receipt settings updated' }] };
}
export const orderCode = (orderId: string) => orderId.slice(-6).toUpperCase();
export const tableCode = (label?: string) => !label ? '-' : /^\d+$/.test(label) ? `T-${label.padStart(2, '0')}` : label;
