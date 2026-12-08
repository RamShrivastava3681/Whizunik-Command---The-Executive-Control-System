# Workflow — Inventory (Stock Allocation → Picking → Packing → Dispatch → Delivery)

Inventory moves only through documents: **GRN credits stock** and **dispatch
debts stock**. Sales orders, purchase orders, proformas, and invoices never
touch stock.

## Supported workflow (current implementation)

### Stock-in (procurement)
1. Create a goods PO → two-checker approval → supplier confirms (public token).
2. `POST /api/goods-receipts` — draft GRN against the PO (no stock).
3. `POST /api/goods-receipts/:id/confirm` — credits `acceptedQty` to the
   Central Warehouse (`direction: "in"` `StockMovement`, reason `Goods
   receipt`), folds qty into the PO.
4. GRN can be cancelled → reversing debit entries (stock-negative guard
   applies).

### Stock reserved for marketplaces
```
POST /api/marketplace-allocations
{ "marketplace": "amazon", "productId": "...", "quantity": 50 }
```
Validates sufficient un-reserved stock at the source location. Active
reservations reduce `availableStock` in `GET /api/stock-summary` but not
on-hand. When a marketplace order is fulfilled:
```
POST /api/marketplace-allocations/consume
{ "marketplace": "amazon", "productId": "...", "quantity": 3 }
```
Depleted reservations raise `marketplace_out_of_stock` alerts.

### Stock-out (sales dispatch)
1. Sales order confirmed + warehouse-approved + client-accepted.
2. Sales invoice created, approved, IRN uploaded.
3. `POST /api/goods-dispatches` — draft dispatch (IRN gate + warehouse sign-off
   checked).
4. `POST /api/goods-dispatches/:id/confirm` — released for picking.
5. `POST /api/goods-dispatches/:id/shipping-status` → `dispatched` — **debts
   stock** (`direction: "out"` `StockMovement`, folds qty into the SO). Once
   only (`stockDebited` flag).
6. `POST /api/goods-dispatches/:id/deliver` — record delivery (no stock).

### Manual stock movements
```
POST /api/stock-movements
{ "productId": "...", "quantity": 10, "direction": "in", "reason": "Opening stock", "notes": "..." }
```
Reasons: `Opening stock`, `Stock adjustment`, `Damage`, `Samples / internal
use`, `Customer return`, `Supplier return`. Manual entries require reason +
notes; SKU/name/unit taken from the catalogue.

```
POST /api/stock-movements/bulk
{ "productId": "...", "movements": [{ "date": "2026-12-01", "direction": "in", "quantity": 100 }] }
```
Max 500 rows per import.

### Stock transfers between locations
```
POST /api/stock-transfers
{ "sourceLocationId": "...", "destinationLocationId": "...", "productId": "...", "quantity": 20 }
```
Creates paired `out` + `in` movements (`direction`), transferId-linked.
`transitMode` defers the destination movement until
`POST /api/stock-transfers/:transferId/receive`. Total company stock is
unchanged. Marketplace reservations are a hard hold at the source.

### Stock adjustments
Use `POST /api/stock-movements` with `reason: "Stock adjustment"` (in or out).

## Stock model

- All inventory lives in the default Central Warehouse unless a location is
  specified.
- `GET /api/stock-summary` computes per-location on-hand qty from confirmed
  movements, subtracts active marketplace allocations, and shows available
  stock.
- `GET /api/goods-sales-orders/:id/stock-check` verifies per-line availability
  (on-hand − reservedByOthers ≥ required) before warehouse sign-off.

## State transitions

| Document | States |
|---|---|
| GoodsReceipt | draft → confirmed → cancelled |
| StockMovement | draft → confirmed; confirmed → cancelled |
| MarketplaceAllocation | active → reversed/consumed |
| GoodsDispatch | draft → confirmed → picking → packed → awaiting_pick → dispatched → in_transit → delivered → cancelled/returned |

## Side effects

- Forecast recompute on every stock change (fire-and-forget)
- Low-stock alerts (`checkAndAlertLowStock`) on out movements
- `DocTimeline` + `WorkflowTask` queue entries at each stage
- `AuditLog` `trackAction` on stock create/confirm/cancel

## Limitations

- No multi-warehouse enforcement beyond the default Central Warehouse fallback
- No batch/expiry tracking
- No putaway/picking slotting
- Cancelled movements simply drop out of the balance (no reversal entry)
