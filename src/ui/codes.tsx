import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

// Code 39: nine elements per character, bar and space alternating, w = wide
const C39: Record<string, string> = Object.fromEntries(('0 nnnwwnwnn,1 wnnwnnnnw,2 nnwwnnnnw,3 wnwwnnnnn,4 nnnwwnnnw,5 wnnwwnnnn,6 nnwwwnnnn,7 nnnwnnwnw,8 wnnwnnwnn,9 nnwwnnwnn,'
  + 'A wnnnnwnnw,B nnwnnwnnw,C wnwnnwnnn,D nnnnwwnnw,E wnnnwwnnn,F nnwnwwnnn,G nnnnnwwnw,H wnnnnwwnn,I nnwnnwwnn,J nnnnwwwnn,K wnnnnnnww,L nnwnnnnww,M wnwnnnnwn,N nnnnwnnww,'
  + 'O wnnnwnnwn,P nnwnwnnwn,Q nnnnnnwww,R wnnnnnwwn,S nnwnnnwwn,T nnnnwnwwn,U wwnnnnnnw,V nwwnnnnnw,W wwwnnnnnn,X nwnnwnnnw,Y wwnnwnnnn,Z nwwnwnnnn,* nwnnwnwnn').split(',').map(x => x.split(' ')));

export function Barcode({ value }: { value: string }) {
  let x = 10; const bars: [number, number][] = [];
  for (const ch of `*${value}*`) {
    [...(C39[ch] ?? '')].forEach((e, i) => { const w = e === 'w' ? 3 : 1; if (i % 2 === 0) bars.push([x, w]); x += w; });
    x += 1;
  }
  return <svg viewBox={`0 0 ${x + 9} 40`} className="mx-auto h-[12mm]" style={{ width: `${(x + 9) * 0.375}mm` }} preserveAspectRatio="none" shapeRendering="crispEdges">
    {bars.map(([at, w]) => <rect key={at} x={at} width={w} height="40" fill="#000" />)}</svg>;
}

export function QrImage({ value }: { value: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => { QRCode.toDataURL(value, { margin: 2, width: 240 }).then(setSrc); }, [value]);
  return <img src={src} alt="" className="mx-auto w-[28mm]" />;
}
