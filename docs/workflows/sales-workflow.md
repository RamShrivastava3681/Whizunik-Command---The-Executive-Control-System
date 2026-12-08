# Workflow — Sales (Order → Proforma → Invoice → Dispatch)

This workflow is implemented end-to-end in `backend/src/routes/index.ts`
(sales block) with side effects in `WorkflowTask`, `DocTimeline`,
`NotificationLog`, and `PaymentReceipt`.

## Supported workflow (current implementation)

### Step 1 — Create customer (debtor)
```
POST /api/debtors
{ "name": "Acme Trading", "contactEmail": "...", "gstin": "...", ... }
```
Result: a `Debtor` record; a default `DebtorPaymentTerm` is auto-created.

### Step 2 — Create a sales order
```
POST /api/goods-sales-orders
{
  "customerId": "<debtorId>",
  "customerName": "Acme Trading",
  "lines": [{ "productId": "<productId>", "orderedQty": 10, "unitPrice": 500 }],
  "paymentTermId": "<termId>"
}
```
Result: `GoodsSalesOrder` with status `draft`. Enters the `stock_check`
workflow task (operations queue).

### Step 3 — Sales review (legacy)
Optional. `POST /api/goods-sales-orders/:id/sales-review` with
`{ action: "submit" }` moves draft → `pending_review`; a reporting manager or
admin can `approve` → `warehouse_pending`. New orders can skip this entirely
via `push`.

### Step 4 — Warehouse sign-off
```
POST /api/goods-sales-orders/:id/warehouse-approve
{ "action": "approve", "stockStatus": "reserved" }
```
Requires `operations`/`factor_admin`/`super_admin`. Validates stock
availability (`assertSOStockAvailable`) — blocks if insufficient (prevents
overselling). Moves `warehouse_pending` → `confirmed`, sets
`warehouseStatus: "approved"`, opens the `create_invoice` treasury task.

### Step 5 — Checker confirmation + send to client
```
POST /api/goods-sales-orders/:id/checker-approve
{ "action": "approve" }
```
Requires `checker`/`factor_admin`/`super_admin`. Re-checks stock. Moves to
`confirmed`, sets `workflowStatus: "sent_to_client"`,
`currentOwnerRole: "client"`, emails the SO PDF to the customer with a one-time
approval token, opens the `client_acceptance` task.

### Step 6 — Client acceptance (public token endpoint)
```
POST /api/approvals/:token
{ "decision": "approved", "comments": "" }
```
No JWT; one-time token. If approved and not locked:
- `advancePct > 0` → opens `create_proforma` treasury task
- otherwise → opens `create_invoice` treasury task
May auto-create a sales invoice (`autoCreateSalesInvoiceFromSO`) and then an
auto dispatch draft (`autoCreateDispatchFromInvoice`) unless a gate (advance
due, credit limit) blocks it.

If rejected: reason required, SO returns to `draft`, stock-check task reopened.

### Step 7 — Create sales invoice
```
POST /api/invoices
{
  "debtorId": "<debtorId>",
  "goodsSalesOrderId": "<soId>",
  "lines": [...],
  "issueDate": "2026-12-08",
  "dueDate": "2026-12-22"
}
```
Gates:
- SO must be confirmed/open, warehouse-approved
- Lines must come from the SO; qty ≤ ordered qty
- Payment-condition gate if SO has a payment term snapshot (advance/full
  verified by Treasury)
- Credit-limit gate if debtor enforcement is on
- One invoice per SO

Result: `Invoice` (status `draft`), opens `tally_create_invoice` task, cash-flow
sync for expected collection.

### Step 8 — Issue / approve invoice
Either `POST /api/invoices/:id/issue` (direct to approved, skips checker) or
checker `PUT /api/invoices/:id` with `status: "approved"`. Opens the treasury
`record_irn` task.

### Step 9 — Record IRN / e-Way Bill
```
POST /api/invoices/:id/irn
{ "irn": "<64-hex>", "ewbNumber": "...", "source": "manual" }
```
Requires finance/checker/treasury/admin. Locks content edits. Auto-creates a
dispatch draft. Alternatively `POST /api/invoices/:id/record-irn-ewb` records
IRN+EWB from Tally.

### Step 10 — Dispatch
```
POST /api/goods-dispatches
{ "goodsSalesOrderId": "<soId>", "lines": [{ "productId": "...", "dispatchedQty": 10 }] }
```
Requires: SO dispatchable (not cancelled/draft/pending_review/fully_dispatched),
warehouse sign-off approved, IRN uploaded on the linked invoice.

Then:
```
POST /api/goods-dispatches/:id/confirm          → confirmed (released for picking)
POST /api/goods-dispatches/:id/submit-to-finance → details_submitted (Finance EWB task)
POST /api/goods-dispatches/:id/shipping-status   → dispatched (DEBITS STOCK)
POST /api/goods-dispatches/:id/deliver           → record delivery
```
At `dispatched`: `direction: "out"` `StockMovement` created, qty folded into
the SO, forecast recomputed.

### Step 11 — Customer return (optional)
```
POST /api/goods-dispatches/:id/return
{ "lines": [{ "productId": "...", "returnedQty": 2 }] }
```
Credits stock back (`direction: "in"`, reason `Customer return`), revokes SO
dispatched qty.

## State transitions

| Document | States | Key transitions |
|---|---|---|
| GoodsSalesOrder | draft, pending_review, warehouse_pending, confirmed, sent_to_client, fully_dispatched, cancelled | submit/approve/push; warehouse approve; checker approve; client accept/reject |
| Invoice | draft, approved, pending, partially_paid, paid, cancelled, rejected, disputed | issue/approve; recordPayment; cancel |
| GoodsDispatch | draft, confirmed, details_submitted, dispatched, in_transit, delivered, cancelled, returned | confirm; submit-to-finance; shipping-status moves; deliver; return |

## Side effects

- `WorkflowTask` queue entries opened/closed at each stage
- `DocTimeline` entries for every status change
- `NotificationLog` emails for queue assignments
- Cash-flow sync (`syncInvoiceToInflow`, `syncInvoicePaymentToInflow`)
- Forecast recompute on stock changes
- Domain events (`writeEvent`) for audit

## Failure scenarios

| Failure | Result |
|---|---|
| Insufficient stock at warehouse sign-off | 400, SO not approved, no task created |
| Client rejects SO | 400 if no reason; SO → draft, stock-check task reopened |
| Payment condition not met | Invoice creation blocked (400); legacy SO = dry-run log only |
| Credit limit exceeded | Invoice/dispatch blocked (400) |
| IRN missing at dispatch | 400 "…has no IRN uploaded — IRN required before warehouse dispatch" |
| Duplicate invoice for an SO | 409 |

## Related endpoints

`GET /goods-sales-orders/:id/stock-check`, `POST /payment-receipts`,
`GET /invoices/:id/pdf`, `GET /invoices/:id/tally-xml`,
`GET /goods-dispatches/:id/packing-slip`
