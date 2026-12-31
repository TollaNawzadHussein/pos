# Café POS
Table-driven POS with a QR guest menu (Sorani, Badini, English).

## Local
`npm ci && npm run build && npm run server`, then open http://localhost:8080.

## Checks
`npm run check` and `npm run lint`

## Vercel
1. Import the GitHub repository. Settings come from `vercel.json`.
2. Add a Redis store (Upstash) from the Vercel Marketplace.
3. Set the variables below for Production. Use a separate store and key for Preview.

| Variable | Production | Preview |
|---|---|---|
| KV_REST_API_URL, KV_REST_API_TOKEN | production store | test store |
| STAFF_KEY | long random value | a different value |
| KDS_KEY | 16+ characters | a different value |
| PUBLIC_MENU_URL | your menu domain | leave empty |

4. Redeploy, open the app, and enter STAFF_KEY under Data.

## Limits
POS records (orders, payments, shifts) stay in the cashier browser. The cloud holds only the menu, table codes and pending requests.
One deployment serves one café. Export backups daily.

## Kitchen tablet
`/kds` can read the current tickets and move them to the next stage, nothing else.
1. Generate a key: `openssl rand -hex 24`. It must differ from `STAFF_KEY`.
2. Vercel, Project Settings, Environment Variables: add `KDS_KEY` (Sensitive, Production) and `KDS_VENUE`.
3. Redeploy. Variables only apply to new deployments.
4. Open `https://<domain>/kds` and enter the key.

The key does not expire. To revoke it, change it and redeploy; tablets then ask for the new one.
