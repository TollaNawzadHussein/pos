import type { IncomingMessage, ServerResponse } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { handle } from '../server/core.js';
import { redisStore } from '../server/store.js';

const env = process.env;
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const url = env.KV_REST_API_URL ?? env.UPSTASH_REDIS_REST_URL, token = env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN;
  const key = env.STAFF_KEY ?? '';
  if (!url || !token || key.length < 24) { res.writeHead(503); return void res.end('{"error":"notReady"}'); }
  await handle(req, res, {
    store: redisStore(url, token),
    isStaff: r => same(String(r.headers['x-staff-key'] ?? ''), key),
    kdsKey: env.KDS_KEY, staffKey: key, kdsVenue: env.KDS_VENUE,
    // the custom domain is for Production; preview deployments always point at themselves
    publicUrl: r => ((!env.VERCEL_ENV || env.VERCEL_ENV === 'production') && env.PUBLIC_MENU_URL?.replace(/\/$/, '')) || `https://${r.headers.host}`,
    ip: r => String(r.headers['x-forwarded-for'] ?? '').split(',')[0].trim(),
  });
}
