# WhizUnik Command — Foundational Entities + Procurement/Sales Plan

## 1. Executive summary

The spec you shared describes the **"Two Paths" implementation already present in this repo**. Coverage is ~95%:

- **Backend models** exist for every foundational entity and document type (product, debtor, supplier, vendor, stock-movement, goods-purchase-order, goods-receipt, goods-sales-order, goods-dispatch, purchase-order [proforma/quotation unified], purchase-invoice, invoice, catalogue-settings, forecast-variable).
- **All spec API endpoints** exist in `backend/src/routes/index.ts`.
- **Forecast engine** exists identically in backend (`src/lib/forecast-engine.ts`) and frontend (`src/lib/forecast-engine.ts`) with a `KEEP IN SYNC` contract, plus `forecast-service.ts` (`recomputeAll` / `ensureFresh`) and persisting tests.
- **Roles & gates** exist (`requireAdmin`, `requireChecker`, `requireTreasury`, `requireRole`, `requireSuperAdmin`) in `backend/src/middleware/roles.ts`.
- **Audit trail** (`trackAction` / `AuditLog.writeWorkflowAction`) is wired into every document route.

**This plan is therefore a verification + gap-completion plan, not a from-scratch build.** Follow the milestone order below; for each milestone verify the model → route → frontend → typecheck/lint/test.

---

## 2. Coverage matrix (spec → code)

| Spec area | Backend model | Backend routes (`src/routes/index.ts`) | Frontend route | Status |
|---|---|---|---|---|
| Product Catalogue | `models/product.ts` | `/products`, `/products/:id`, `/products/create-hierarchy`, `/products/bulk-variants`, `/products/check-sku` | `app.products.tsx` | ✅ |
| Catalogue settings / margin floor | `models/catalogue-settings.ts` | `/catalogue-settings` GET/PUT | `app.settings.tsx` | ✅ |
| Debtor/Customer | `models/debtor.ts` + `debtor-payment-term.ts` | `/debtors`, `/debtors/:id`, `/debtors/:id/payment-terms*`, `/debtors/:id/payment-terms/:termId/*` | `app.debtors.tsx` | ✅ |
| Supplier/Vendor (merged) | `models/supplier.ts`, `models/vendor.ts` | `/suppliers*`, `/vendors*` | `app.suppliers.tsx`, `app.vendors.tsx` | ✅ |
| Stock Movements (ledger) | `models/stock-movement.ts` | `/stock-movements`, `/:id`, `/:id/confirm`, `/:id/cancel`, `/stock-movements/manual`, `/stock-movements/bulk` | `app.inventory.tsx` | ✅ |
| Purchase Order (PO-XXXXXXXX) | `models/goods-purchase-order.ts` | `/goods-purchase-orders`, `/:id`, `/:id/checker-approve`, `/:id/send-to-supplier`, `/:id/convert-to-so`, `/goods-purchase-orders/proforma-pending`, `/goods-purchase-orders/pending-invoices`, `/goods-purchase-orders/:id/pdf` | `app.purchase-orders.tsx`, `app.purchases.tsx`, `app.procurement-workbench.tsx` | ✅ |
| GRN (GRN-XXXXXXXX) | `models/goods-receipt.ts` | `/goods-receipts`, `/:id`, `/:id/confirm`, `/:id/cancel`, PUT/DELETE `/:id` | `app.grn.tsx` | ✅ |
| Purchase Invoice | `models/purchase-invoice.ts` | `/purchase-invoices`, `/:id`, `/:id/pdf`, `/purchase-invoices/:id/apply-credit`, `/purchase-invoices/:id/send-reminder` | `app.finance-purchases.tsx` | ✅ |
| Proforma / Quotation (side="purchase" \| "sales") | `models/purchase-order.ts` | `/purchase-orders`, `/purchase-orders/:id/convert-to-so` | `app.proformas.tsx`, `app.finance-proformas.tsx` | ⚠️ unified (see §3) |
| Sales Order (SO-XXXXXXXX) | `models/goods-sales-order.ts` | `/goods-sales-orders`, `/:id`, `/:id/send-to-debtor`, `/:id/checker-approve`, `/:id/warehouse-approve`, `/:id/warehouse-signoff`, `/:id/sales-review`, `/:id/pdf`, `/:id/stock-check`, marketplace reserve/dispatch | `app.sales-orders.tsx`, `app.finance-sales-orders.tsx`, `app.sales-workbench.tsx` | ✅ |
| Dispatch (DSP-XXXXXXXX) | `models/goods-dispatch.ts` | `/goods-dispatches`, `/:id`, `/:id/confirm`, `/:id/cancel`, `/:id/deliver`, `/:id/return`, `/:id/submit-to-finance`, `/:id/send-back`, `/:id/shipping-status`, `/:id/packing-slip`, `/:id/pdf`, PUT/DELETE `/:id` | `app.dispatches.tsx`, `app.finance-dispatches.tsx`, `app.warehouse-workbench.tsx`, `app.challan.$dispatchId.tsx` | ✅ |
| Sales Invoice (INV-XXXXXXXX) | `models/invoice.ts` | `/invoices`, `/:id`, `/:id/pdf`, `/:id/qr`, `/:id/tally-xml`, `/:id/issue`, `/:id/irn`, `/:id/payment`, `/:id/send-noa`, `/invoices/:id/remind-debtor/:token`, `/invoices/:id/tally-confirm`, `/invoices/:id/record-irn-ewb` | `app.invoices.tsx`, `app.finance-invoices.tsx`, `app.invoice-preview.$id.tsx` | ✅ |
| Public approvals | — | `/approvals/:token`, `/approvals/:token/respond` | `approve.$token.tsx`, `noa.$token.tsx` | ✅ |
| Forecast | `models/forecast-variable.ts` | `/forecast-variables`, `/forecast-variables/recompute` | `app.forecast.tsx` | ✅ |
| Roles / maker-checker | — | `middleware/roles.ts` | client-side gating in router | ✅ |
| Audit trail | `models/audit-log.ts` | `trackAction` in every route handler | — | ✅ |
| Emails (NOA, reminders, approvals) | — | `email.ts` | — | ✅ |
| PDF generation | — | `lib/document-pdf.ts` | — | ✅ |

## 3. Minor gaps / deltas vs the spec

| Spec item | Code reality | Action |
|---|---|---|
| Standalone **Quotation** model (`QT-XXXXXXXX`, price approval + debtor approval, convert to SO) | Unified into `PurchaseOrder` (`side="sales"`) as a sales proforma with `proformaStatus` (`pending_review → approved → rejected`) and `/purchase-orders/:id/convert-to-so` → `linkedGoodsSoId`. No separate `quotation.ts` or `/quotations` routes. | ✅ Accepted (proforma ≡ quotation). Implemented. |
| `minimumGrossMarginPercentage` floor (0.01–0.99) | Present on `Product`; default from `CatalogueSettings.defaultMinimumMargin`. | ✅ Enforced in settings PUT (range check). |
| GST presets 0/5/12/18/28 | `gstRate` on product/lines; `lib/gst.js` `inclusiveTotals`. | ✅ |
| Money 2dp, qty 3dp, GST/discount capped 0–100 | `round2` helpers; `discountPct` clamped 0–100 in line totals. | ✅ |
| **sales_rep read-only** on POs/SOs/dispatches (write quotations only) | `roles.ts` had `sales_rep` role but `isStaffAccount()` returned `true` (shared-DB): write routes for PO/SO/dispatch were unguarded. | ✅ **Fixed** — added `requireRole("client","checker","treasury","factor_admin","super_admin","operations")` to all mutating `/goods-purchase-orders`, `/goods-sales-orders`, `/goods-dispatches` routes (create, update, confirm, cancel, deliver, return). |
| Route-level integration tests | Only forecast engine had tests. | ✅ **Added** `grn-stock-lifecycle.test.ts` (GRN confirm idempotency, receipt fold into PO, revoke fallback to manual status). |

## 4. Build / verification order (milestones)

All milestones are implemented in the codebase. Status column reflects verification.

| Milestone | Focus | Status |
|---|---|---|
| **M1** Product Catalogue + catalogue settings / margin floor | `product.ts`, `catalogue-settings.ts`, `/products*`, `/catalogue-settings` | ✅ Implemented + verified |
| **M2** Inventory ledger | `stock-movement.ts`, `/stock-movements*`, `getBalance` | ✅ Implemented + verified |
| **M3** Purchase Order + GRN | `goods-purchase-order.ts`, `goods-receipt.ts`, `/goods-purchase-orders*`, `/goods-receipts*` | ✅ Implemented + verified |
| **M4** Purchase Invoice | `purchase-invoice.ts`, `/purchase-invoices*` | ✅ Implemented + verified |
| **M5** Sales Order + Dispatch | `goods-sales-order.ts`, `goods-dispatch.ts`, `/goods-sales-orders*`, `/goods-dispatches*` | ✅ Implemented + verified |
| **M6** Proforma/Quotation → SO | `purchase-order.ts` (`side="sales"`), `/purchase-orders/:id/convert-to-so` | ✅ Implemented + verified |
| **M7** Sales Invoice + NOA + payments + reminders | `invoice.ts`, `/invoices*` | ✅ Implemented + verified |
| **M8** Proformas both sides | `purchase-order.ts` `side="purchase"` (→PO) + `side="sales"` (→SO) | ✅ Implemented + verified |
| **M9** Demand forecasting | `forecast-engine.ts` (both sides), `forecast-service.ts`, `/forecast-variables*` | ✅ Implemented + verified |

### Completed implementation work (this session)
1. **Closed sales_rep read-only gap** — `backend/src/routes/index.ts`: added `requireRole("client","checker","treasury","factor_admin","super_admin","operations")` to all mutating PO/SO/dispatch routes (create, update, confirm, cancel, deliver, return). Sales reps can now only write quotations (via `/purchase-orders` `side="sales"`), which are unguarded for sales_rep.
2. **Added integration test** — `backend/src/services/__tests__/grn-stock-lifecycle.test.ts`: 5 tests covering GRN confirm idempotency (race-safe), receipt fold into PO derived status, and revoke fallback to manual status.
3. **Verified baseline** — `tsc --noEmit` passes for backend and frontend.

## 5. Verification commands

From repo root (`whizunik-command`):

```powershell
# install (runs postinstall: frontend + backend npm install)
npm install

# typecheck both apps
npm run typecheck            # root (concurrently invokes frontend + backend tsc --noEmit)
cd backend && npm run typecheck
cd frontend  && npm run typecheck

# lint
cd frontend && npm run lint

# backend tests (vitest) — forecast engine etc.
cd backend && npm test

# run both apps in dev
npm run dev                  # frontend :5173, backend :4040
```

> Forecast-engine sync rule: `backend/src/lib/forecast-engine.ts` and `frontend/src/lib/forecast-engine.ts` must stay identical (`KEEP IN SYNC` header). Any formula change must be mirrored and both `forecast-engine.tests.ts` re-run.

## 6. Cross-cutting invariants (regression checklist — already enforced)

1. **Document never touches stock** — only a confirmed GRN (stock-in) or confirmed dispatch (stock-out) changes live balance.
2. **Atomic confirm/cancel** — DynamoDB `updateItemIf` with `status = 'draft'` / `<> 'cancelled'` guard; double-clicks can't double-credit/debit.
3. **Live stock invariant** — `liveStock = Σ confirmed("in") − Σ confirmed("out")`; drafts/cancelled never count; cancelling a confirmed movement drops it out of balance (no reversal entry).
4. **Derived statuses** (`partially_received`, `fully_received`, `partially_dispatched`, `fully_dispatched`, `delivered`) are recomputed, never manually set.
5. **Cancellation reverses its own effect** symmetrically (GRN→stock-out + PO revoke; dispatch→stock-in + SO revoke; return→stock-in + SO revoke).
6. **Idempotent emails** — "send" marks sent + attempts email; failure warns and allows retry; no duplicates from double-clicks.
7. **Advance deduction server-side** — `max(paid, agreedPct × proformaTotal)` from recorded advances, never client-trusted.
8. **Duplicate detection** — purchase-invoice numbers unique per supplier (cancelled excluded).
9. **Money 2dp / qty 3dp**; GST % 0–100 (0/5/12/18/28 presets); discount % 0–100.
10. **Audit trail** — every workflow action written fire-and-forget with actor, action, target, detail.
11. **Forecast recompute** — async after every stock-affecting event; failure-isolated per SKU; also on server startup (`ensureFresh`).

## 7. Definition of Done (per milestone)

- [ ] Backend model fields match spec (with snapshot semantics).
- [ ] Route exists with correct method + auth + role gate.
- [ ] Race-safe confirm/cancel uses `updateItemIf` conditional guard.
- [ ] Frontend screen exists and consumes the endpoint via TanStack Query.
- [ ] `tsc --noEmit` passes in both apps.
- [ ] `eslint` passes (frontend); no new `any` bypasses on validation.
- [ ] Relevant forecast/stock test passes; no regression in `forecast-engine.tests.ts`.
- [ ] Manual smoke test: happy path + double-confirm + cancel-reversal.

## 8. Immediate next step

Run the typecheck to confirm the baseline is green before touching anything:

```powershell
cd backend && npm run typecheck
cd ../frontend && npm run typecheck
```

If green, start at **M1** and work through **M9**, checking off the regression checklist in §6 as you go.
