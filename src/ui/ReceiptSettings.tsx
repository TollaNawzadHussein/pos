import { ReactNode, useState } from 'react';
import { Printer } from 'lucide-react';
import type { Lang, Staff } from '../domain/types';
import { addItem, State } from '../services/orders';
import { receiptFields, ReceiptFields, saveReceipt } from '../services/receiptSettings';
import { compress } from './image';
import { Receipt } from './Print';

interface P { state: State; me: Staff; lang: Lang; t: (k: string) => string; run: (f: (s: State) => State) => boolean; print: (n: ReactNode) => void }

export function ReceiptSettings({ state, me, lang, t, run, print }: P) {
  const [f, setF] = useState<ReceiptFields>(() => receiptFields(state.settings)), [saved, setSaved] = useState(false);
  const change = (p: Partial<ReceiptFields>) => { setF(x => ({ ...x, ...p })); setSaved(false); };
  const text = (k: 'name' | 'branch' | 'address1' | 'address2' | 'phone' | 'note', label: string) =>
    <label className="grid gap-1 text-sm">{t(label)}<input className="field" dir={k === 'phone' ? 'ltr' : 'auto'} value={f[k]} onChange={e => change({ [k]: e.target.value })} /></label>;
  function preview() {
    // sample lines on a throwaway copy, never saved
    let demo: State = { ...state, orders: [], payments: [], settings: { ...state.settings, ...f } };
    const table = state.tables.find(x => x.active);
    if (!table) return;
    for (const m of state.menu.filter(x => x.inStock && !x.archived).slice(0, 2)) demo = addItem(demo, table.id, m, me.id, [], t('note'));
    if (demo.orders[0]) print(<Receipt state={demo} orderId={demo.orders[0].id} staff={me.name} lang={lang} t={t} />);
  }
  return <section className="panel grid content-start gap-2 rounded-xl p-4 lg:col-span-2"><h2 className="text-lg font-bold">{t('receiptSettings')}</h2>
    <div className="grid gap-2 sm:grid-cols-2">{text('name', 'storeName')}{text('branch', 'branch')}{text('address1', 'address1')}{text('address2', 'address2')}{text('phone', 'phone')}{text('note', 'footer')}
      <label className="grid gap-1 text-sm">{t('template')}<select aria-label={t('template')} className="field panel" value={f.template} onChange={e => change({ template: e.target.value as ReceiptFields['template'] })}>
        <option value="standard">{t('tStandard')}</option><option value="compact">{t('tCompact')}</option></select></label>
      <label className="grid gap-1 text-sm">{t('codeMode')}<select aria-label={t('codeMode')} className="field panel" value={f.codeMode} onChange={e => change({ codeMode: e.target.value as ReceiptFields['codeMode'] })}>
        <option value="none">{t('cNone')}</option><option value="code">{t('cCode')}</option><option value="barcode">{t('cBarcode')}</option><option value="qr">QR</option></select></label>
    </div>
    <label className="text-sm">{t('extraQr')} <input type="file" accept="image/*" onChange={async e => { const file = e.target.files?.[0]; if (file) try { const qr = await compress(file); run(s => ({ ...s, settings: { name: '', note: '', ...s.settings, qr } })); } catch { e.target.value = ''; } }} />
      {state.settings?.qr && <button className="btn" onClick={() => run(s => ({ ...s, settings: { ...s.settings!, qr: undefined } }))}>{t('remove')}</button>}</label>
    <div className="flex flex-wrap items-center gap-2">
      <button className="btn bg-teal-600 text-white" onClick={() => setSaved(run(s => saveReceipt(s, me, f)))}>{t('save')}</button>
      <button className="btn flex items-center gap-2" onClick={preview}><Printer size={16} strokeWidth={1.5} />{t('previewReceipt')}</button>
      {saved && <span role="status">{t('savedOk')}</span>}
    </div>
  </section>;
}
