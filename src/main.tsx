import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
// hide any photo that fails to load
addEventListener('error', e => { if (e.target instanceof HTMLImageElement) e.target.style.display = 'none'; }, true);
const root = createRoot(document.getElementById('root')!);
if (!navigator.locks) root.render(<App />);
else navigator.locks.request('cafe-pos', { ifAvailable: true }, lock => {
  if (!lock) { root.render(<p style={{ padding: 24 }}>سیستەمەکە لە تابێکی تر کراوەیە.</p>); return; }
  root.render(<App />);
  return new Promise<never>(() => {});
});
