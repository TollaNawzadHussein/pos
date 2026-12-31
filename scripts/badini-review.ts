import { readFileSync, writeFileSync } from 'node:fs';
import { badini, d } from '../src/ui/i18n';

type Row = { file: string; key: string; en: string; sorani: string; badini: string };
const rows: Row[] = Object.entries(d).map(([key, v]) => ({ file: 'src/ui/i18n.ts', key, en: v[1], sorani: v[0], badini: badini[key] ?? '' }));
function page(file: string, after: string) {
  const src = readFileSync(file, 'utf8'), body = src.slice(src.indexOf('const W='), src.indexOf(after));
  const W = new Function(`${body}; return W;`)() as Record<'ckb' | 'bad' | 'en', Record<string, string>>;
  for (const key of Object.keys(W.en)) rows.push({ file, key, en: W.en[key], sorani: W.ckb[key] ?? '', badini: W.bad[key] ?? '' });
}
page('public/guest.html', 'const BAD=');
page('public/kds.html', 'const NEXT=');
const missing = rows.filter(r => !r.badini || !r.sorani);
if (missing.length) { console.error('missing', missing.map(r => `${r.file}:${r.key}`)); process.exit(1); }
writeFileSync('docs/badini-review.json', JSON.stringify(rows, null, 1));
console.log(`badini review: ${rows.length} strings`);
