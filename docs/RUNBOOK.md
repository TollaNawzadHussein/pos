# Release runbook

## 1. Before deploying
    npm ci && npm run check && npm run lint && npm run build
    git status        # no .env, qr-data.json, backups or node_modules
    git add -A && git commit -m "Release v14" && git push

## 2. One Vercel project per cafe
Never share a Redis store or a key between cafes.

| Variable | Production | Preview |
|---|---|---|
| KV_REST_API_URL, KV_REST_API_TOKEN | this cafe's store | separate test store |
| STAFF_KEY | random, 24+ characters | different |
| KDS_KEY | random, 16+, not STAFF_KEY | different |
| KDS_VENUE | ID shown on the Data page (usually main) | main |
| PUBLIC_MENU_URL | the menu domain | leave unset |

Redeploy after any change. Enter STAFF_KEY under Data. Table count, zones, name and branch are set in Settings.

## 3. Field test (record pass or fail)
1. iPhone Safari: scan a table tent, enter the code, order. Switch to light, reload: it stays light.
2. Print one A4 and one 80mm QR sheet with "Include the table code" OFF; scan both.
3. Scan a receipt barcode (Code 39). If it reads as a number starting with A, turn Code 32 off.
4. Thermal print: 80mm paper, 100% scale, no margins, headers and footers off.
   For standard and compact, in Sorani, Badini and English, check: 72-80mm wide, no border or shadow,
   no cut-off right-to-left line, total readable, Kurdish marks not overlapping.
5. Void a sent item: wrong manager PIN five times locks for 30 seconds. The entry stays in the void log.
6. Close a shift with a table open: a warning must be ticked. Compare expected and counted cash.
7. Unplug the network: "Not synced" appears. Reconnect: it clears and no order is doubled.
8. Export a backup, change an order, restore. Compare the record counts and note how long it took.
9. Before go-live: Wipe data with "Reset to the 20 default tables" if test tables were added. The audit log is kept.
