import { ReactNode } from 'react';
import { X } from 'lucide-react';
import { createPortal } from 'react-dom';
import type { Lang, ZReport } from '../domain/types';
import type { State } from '../services/orders';
import { receipt, Ticket } from '../services/output';
import { orderCode, receiptFields, tableCode } from '../services/receiptSettings';
import { Barcode, QrImage } from './codes';
import { Attribution } from './Branding';
import { money } from './i18n';

type T = (k: string) => string;
const Line = ({ a, b }: { a: ReactNode; b: ReactNode }) => <div className="flex justify-between gap-2"><span>{a}</span><span>{b}</span></div>;

export function Preview({ children, t, onClose, wide }: { children: ReactNode; t: T; onClose: () => void; wide?: boolean }) {
  return createPortal(<div className="print-root fixed inset-0 z-50 overflow-auto bg-black/70 p-4">
    <div className="no-print mx-auto mb-2 flex w-[80mm] gap-2 text-white">
      <button className="btn flex-1" onClick={() => window.print()}>{t('print')}</button><button className="btn" onClick={onClose}><X strokeWidth={1.5} /></button></div>
    <div className={`paper mx-auto ${wide ? 'a4 w-[190mm]' : 'w-[80mm]'} bg-white p-[4mm] text-[12px] leading-5 text-black`}>{children}</div>
  </div>, document.body);
}

export function Receipt({ state, orderId, paymentId, staff, lang, t }: { state: State; orderId: string; paymentId?: string; staff: string; lang: Lang; t: T }) {
  const r = receipt(state, orderId, paymentId), f = receiptFields(state.settings), dir = lang === 'en' ? 'ltr' : 'rtl';
  const code = orderCode(r.order.id), at = new Date(r.payment?.at ?? Date.now()), compact = f.template === 'compact';
  const m = (n: number) => <bdi dir={dir} className="whitespace-nowrap">{money(n, lang)}</bdi>;
  const meta = [[t('orderNo'), <bdi dir="ltr" key="o">{code}</bdi>], [t('table'), <bdi dir="ltr" key="t">{tableCode(r.table)}</bdi>],
    [t('staffName'), <bdi key="s">{staff}</bdi>], [t('date'), <bdi dir="ltr" key="d">{at.toLocaleDateString('en-GB')} {at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</bdi>]] as const;
  return <div dir={dir} className={`receipt ${compact ? 'receipt-compact' : ''}`}>
    <header className="text-center">
      {!compact && state.settings?.logo && <img src={state.settings.logo} alt="" className="mx-auto mb-1 max-h-[16mm]" />}
      <h1 className="text-lg font-bold"><bdi>{f.name || t('menu')}</bdi></h1>
      {[f.branch, f.address1, f.address2].filter(Boolean).map((x, i) => <p key={i}><bdi>{x}</bdi></p>)}
      {f.phone && <p><bdi dir="ltr">{f.phone}</bdi></p>}
    </header><hr />
    <dl className="meta">{meta.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><hr />
    <ul>{r.items.map(i => { const unit = i.unitPrice + i.modifiers.reduce((a, x) => a + x.price, 0), extra = [...i.modifiers.map(x => x.name[lang]), i.note].filter(Boolean);
      return <li key={i.id} className="line"><bdi dir="ltr">{i.qty}x</bdi>
        <div className="min-w-0"><bdi>{i.name[lang]}</bdi>{extra.map((x, n) => <p key={n} className="extra"><bdi>{x}</bdi></p>)}</div>{m(unit * i.qty)}</li>; })}</ul><hr />
    <Line a={t('subtotal')} b={m(r.subtotal)} />
    {r.discount > 0 && <Line a={t('discount')} b={m(r.discount)} />}{r.tax > 0 && <Line a={t('tax')} b={m(r.tax)} />}
    <div className="total"><Line a={t('total')} b={m(r.total)} /></div>
    {r.payment ? <><Line a={`${t(r.isShare ? 'share' : 'paid')} (${t(r.payment.method)})`} b={m(r.payment.amount)} />
      {r.left > 0 && <Line a={t('due')} b={m(r.left)} />}</> : <p className="text-center">{t('unpaidBill')}</p>}
    {state.settings?.qr && <img src={state.settings.qr} alt="" className="mx-auto my-2 w-[30mm]" />}
    {f.note && <p className="mt-2 text-center"><bdi>{f.note}</bdi></p>}
    {f.codeMode !== 'none' && <div className="mt-2 text-center">
      {f.codeMode === 'barcode' && <Barcode value={code} />}{f.codeMode === 'qr' && <QrImage value={code} />}<bdi dir="ltr">{code}</bdi></div>}
    <Attribution />
  </div>;
}

export const KitchenTicket = ({ k, t }: { k: Ticket; t: T }) => <div className="text-base">
  <h1 className="text-2xl font-bold">{t('table')} {k.table}</h1><p>{k.zone} ({t(k.station)}) {new Date(k.sentAt).toLocaleTimeString('en-GB')}</p><hr />
  {k.lines.map(l => <div key={l.id} className={l.voided ? 'line-through' : ''}><b>{l.qty}× {l.name}</b>{l.extra && <p>{l.extra}</p>}</div>)}
</div>;

export const ZSlip = ({ z, counted, lang, t }: { z: ZReport; counted?: number; lang: Lang; t: T }) => <>
  <h1 className="text-center text-lg font-bold">{t('zreport')}</h1><p dir="ltr">{new Date().toLocaleString('en-GB')}</p><hr />
  {(['openingCash', 'cash', 'card', 'expenses', 'drawerExpenses', 'expected'] as const).map(k => <Line key={k} a={t(k)} b={money(z[k], lang)} />)}
  <Line a={t('tickets')} b={z.tickets} /><Line a={t('openCount')} b={z.openTables} />
  {counted !== undefined && <><Line a={t('counted')} b={money(counted, lang)} /><Line a={t('difference')} b={<span dir="ltr">{money(counted - z.expected, lang)}</span>} /></>}
</>;
