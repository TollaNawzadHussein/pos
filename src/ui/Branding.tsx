/** Licence settings. Fill in the links; empty ones are not shown. */
export const BRAND = {
  whiteLabelEnabled: false,
  name: 'Tolla Nawzad Hussein',
  whatsapp: 'https://wa.me/9647508920469',
  profiles: [] as { label: string; url: string }[], // rawatolla profile links
};
export const Attribution = () => BRAND.whiteLabelEnabled ? null : <p dir="ltr" className="mt-3 text-center text-xs opacity-60">
  Powered by {BRAND.whatsapp ? <a className="underline" href={BRAND.whatsapp} target="_blank" rel="noreferrer">{BRAND.name}</a> : BRAND.name}
  <span className="ms-2">@rawatolla</span>{BRAND.profiles.map(p => <a key={p.url} className="ms-2 underline" href={p.url} target="_blank" rel="noreferrer">{p.label}</a>)}
</p>;
export const signed = (csv: string) => BRAND.whiteLabelEnabled ? csv : `${csv}\r\n\r\n"Powered by ${BRAND.name}","${BRAND.whatsapp}"`;
