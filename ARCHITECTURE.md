# Café POS: Phase 1 Architecture

## Layers
UI (React) → hooks → domain services (pure TS) → repository interface → IndexedDB + outbox → sync API → PostgreSQL

## Rules
- Money is integer IQD. No floats. Tax and percent discount are in basis points.
- Table colour is derived from its open order, never stored.
- One open order per table. Item prices are snapshotted when added.
- Offline writes go to an outbox with a unique opId; the server applies each once (processed_ops).
- On sync the server checks each snapshot against item_price_history and recomputes totals.
- Closing an order (payments + status + audit) is one transaction.
- audit_log is append-only.

## Table operations
- Transfer: move the order to a free table.
- Merge: move items to the target order; source becomes `merged`, its table frees up.
- Split by item: move chosen quantities to a new order with no table. Split equally: several payments on one order.

## Security limits
A 4-digit PIN is easy to brute-force if its hash leaks. The server must verify and rate-limit it.
Offline PIN checks are a convenience, not strong protection; keep manager hashes off shared devices if possible.

## Printing
Many thermal printers cannot shape Sorani in text mode, so receipts will be printed as 80mm HTML/raster.
