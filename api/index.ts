import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHmac } from 'node:crypto';
import { handle } from '../server/core.js';
import { redisStore } from '../server/store.js';

const env = process.env;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const url = env.KV_REST_API_URL ?? env.UPSTASH_REDIS_REST_URL, token = env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN;
  const key = env.STAFF_KEY ?? '';
  if (!url || !token || key.length < 24) { res.writeHead(503); return void res.end('{"error":"storeDown"}'); }
  await handle(req, res, {
    store: redisStore(url, token),
    posOrigin: r => r.headers['x-pos'] === '1',
    venue: env.POS_VENUE || 'main', setupKey: key, allowReset: env.ALLOW_OWNER_RESET === 'true',
    secret: env.SESSION_SECRET || createHmac('sha256', key).update('session').digest('hex'),
    kdsKey: env.KDS_KEY, staffKey: key, kdsVenue: env.KDS_VENUE,
    // the custom domain is for Production; preview deployments always point at themselves
    publicUrl: r => ((!env.VERCEL_ENV || env.VERCEL_ENV === 'production') && env.PUBLIC_MENU_URL?.replace(/\/$/, '')) || `https://${r.headers.host}`,
    ip: r => String(r.headers['x-forwarded-for'] ?? '').split(',')[0].trim(),
  });
}
