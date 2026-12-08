# Error Reference

## Error response format

All JSON API errors use a single field:

```json
{ "error": "<human-readable message>" }
```

Multipart upload errors and reports follow the same shape. Document download
endpoints return HTML error pages for the public reminder/NOA flows.

HTTP status codes are standard; the centralized `apiErrorHandler` converts
unexpected errors to a generic `500 { error: "Internal server error" }` while
logging the full detail server-side (clients never see stack traces).

## HTTP status codes used

| Code | Meaning | When |
|---|---|---|
| 200 | OK | Successful GET/PUT/DELETE |
| 201 | Created | Successful POST |
| 202 | Accepted | Background sync started (`/amazon/sync`, `/channels/:channel/sync`) |
| 400 | Bad request | Validation / business-rule failure |
| 401 | Unauthorized | Missing/invalid/expired token; account deleted |
| 403 | Forbidden | Insufficient role; CSRF origin rejected |
| 404 | Not found | Resource missing; invalid/used one-time token |
| 409 | Conflict | Duplicate SKU/invoice; already approved; already confirmed |
| 413 | Payload too large | Body or file exceeds limit |
| 415 | Unsupported media type | Rejected file upload (magic bytes) |
| 422 | Unprocessable entity | Tally export validation failed |
| 429 | Too many requests | Rate limit exceeded |
| 500 | Internal server error | Generic (detail logged server-side) |

## Authentication errors

| Status | Message | Cause |
|---|---|---|
| 401 | `No token provided` | No cookie or Bearer header |
| 401 | `Invalid or expired token` | Bad signature or expired JWT |
| 401 | `Account no longer exists` | User deleted after token issued |
| 401 | `Authentication required` | `requireRole` without a user |
| 401 | `Invalid credentials` | Login: unknown user or wrong password (opaque) |
| 403 | `Requires one of: <roles>` | Missing required role |
| 403 | `Cross-origin request rejected` | CSRF origin guard |
| 429 | `Too many login attempts...` | Login rate limit |
| 429 | `Too many signup attempts...` | Signup rate limit |

## Validation errors (representative)

| Endpoint | Status | Message |
|---|---|---|
| `POST /auth/signup` | 400 | `Email is required` / `Password must be at least 6 characters` / `companyName Must be at most 200 characters` |
| `POST /auth/signup` | 409 | `Email already registered` |
| `POST /sku-masters/:type` | 400 | `Invalid master type` |
| `POST /products` | 400 | `HSN code is required` |
| `PUT /sku-masters/:id` | 409 | `This code is already used by SKUs and cannot be changed` |
| `POST /stock-movements` | 400 | `Quantity must be greater than zero` / `Direction must be Credit (in) or Debit (out)` / `Notes are required for every manual inventory entry` |
| `POST /debtors` | 400 | `Invalid customer type: ...` |
| `POST /goods-sales-orders` | 400 | `Quantity must be greater than zero` / `Discount must be a percentage between 0 and 100` / `Selected payment term is not approved for this customer` |
| `POST /invoices` | 400 | `Select a customer` / `Add at least one product line` / `A linked sales order is required` / `Credit limit exceeded — ...` |
| `POST /invoices` | 409 | `Sales order <n> already has invoice <n> — one sales order can create only one invoice` |
| `PUT /purchase-invoices/:id` | 400 | `Enter the UTR / payment reference before recording the payment` / `A <status> invoice cannot be edited` |
| `POST /goods-purchase-orders/:id/checker-approve` | 409 | `You have already approved this purchase order — a second, different checker must approve it` |
| `POST /goods-receipts/:id/confirm` | 400 | `Received quantity differs from the pending PO quantity — add a warehouse note first` |
| `POST /goods-dispatches/:id/shipping-status` | 400 | `... only N available in <warehouse>; cannot dispatch M` |
| `POST /marketplace-allocations` | 400 | `Insufficient un-reserved stock at <location>. Available: N, Requested: M` |
| `POST /stock-transfers` | 400 | `Source and destination must be different` / `Insufficient un-reserved stock at source location.` |
| `POST /bulk-payments/process` | 400 | zod validation message (first error) |
| `POST /approvals/:token/respond` | 400 | `decision must be 'approved' or 'rejected'` / `Please give a reason so Sales can act on it` |
| `POST /approvals/:token/respond` | 404 | `This approval link is invalid or has already been used` |
| `GET /reports/*` | 500 | `{ error: err.message }` |

## Business-rule errors

- **IRN lock:** `IRN is recorded — this e-invoice is locked. Use cancellation or a credit note to correct it` (PUT on invoices with IRN).
- **One document per SO/PO:** one invoice per sales order, one dispatch per sales order (409).
- **Dispatch IRN gate:** `...has no IRN uploaded — IRN is required before warehouse dispatch` (400).
- **Warehouse gate:** `Warehouse sign-off required — this sales order is currently "..."` (400).
- **Credit limit:** `Credit limit exceeded — this invoice (₹N) would push exposure to ₹N over limit ₹N` (400).
- **GRN stock-negative:** `Cannot cancel <receiptNumber>: reversing it would make stock negative ...` (400).
- **Proforma transitions:** `Proforma must be approved before it can be funded` / `This proforma is already funded` (400).

## Database errors

- `404 { error: "Not found" }` / `"{entity} not found"` — standard get-by-id misses.
- `500 { error: err.message }` — unexpected DynamoDB or service failures (generic message to client).

## External integration errors

- Tally export validation: `422` with `error`, `records` (with `errors`/`warnings`), and `errors` array.
- E-Way Bill: `404` if not found, `409` if already exists/generated, `400` if below threshold, `500` otherwise.
- Amazon: sync failures are recorded as `MarketplaceAmazonException` records (not HTTP errors); diagnostics endpoints report classifications.

## Rate-limit errors

| Limiter | Window | Limit | 429 message |
|---|---|---|---|
| Login (failed) | 15 min | 30 / IP | `Too many login attempts. Please try again later.` |
| Login per account (failed) | 15 min | 10 / account+IP | `Too many login attempts for this account. Please try again later.` |
| Signup | 60 min | 10 / IP | `Too many signup attempts. Please try again later.` |
| Public token | 15 min | 60 / IP | `Too many requests. Please try again later.` |
| Authenticated API | 60 s | 1000 / IP | `Too many requests. Please try again later.` |

Slow-down (express-slow-down) throttles repeated failed logins starting after
10 failures (up to 10 s delay) without consuming the hard limit.

## Idempotency notes

- Dispatch confirm, GRN confirm, and public approval-token responses are
  atomic (conditional `updateItemIf`); retrying returns `alreadyConfirmed` /
  `alreadyCancelled` / `404 link already used` safely.
- Create endpoints (invoice, PO, GRN, dispatch draft) are **not** idempotent:
  retry only after confirming the first call failed (GET first).
- Amazon order import has automatic duplicate prevention.
