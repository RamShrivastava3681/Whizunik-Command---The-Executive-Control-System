# Integration Guide for External Developers

This guide walks through integrating with the Whizunik Command Platform API end to end,
using JavaScript and Axios. All examples target the development base URL
`http://localhost:4040`. Replace with your production base URL (configured via
`APP_URL` / `CORS_ORIGIN`; no production URL is hard-coded in the repo).

## Prerequisites

- A user account on the platform (created via `POST /api/auth/signup` or by the
  super admin via `POST /api/admin/users/create`).
- Valid credentials (email + password).
- SMTP configured (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`) if you need email
  flows (document approvals, NOA, reminders).
- For file uploads: an S3 bucket configured (`S3_BUCKET`, AWS credentials).

## Step 1 — Obtain API credentials

There are no API keys. Authentication is via email/password JWT sessions.

1. Create an account:
```bash
curl -X POST http://localhost:4040/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"email":"integrator@example.com","password":"Str0ng!Pass","companyName":"Integrator Co","contactName":"Integrator User"}'
```
2. Log in to obtain the session cookie:
```bash
curl -X POST http://localhost:4040/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"integrator@example.com","password":"Str0ng!Pass"}' \
  -c cookies.txt
```
The server sets the `auth_token` httpOnly cookie. Subsequent requests must
include cookies (`-b cookies.txt` in cURL, `credentials: "include"` in Fetch,
`withCredentials: true` in Axios). Alternatively send
`Authorization: Bearer <jwt>`.

## Step 2 — Authenticate (Axios example)

```js
import axios from "axios";

const base = "http://localhost:4040/api";
const client = axios.create({
  baseURL: base,
  withCredentials: true,   // send/receive the httpOnly session cookie
});

// Login
await client.post("/auth/login", {
  email: "integrator@example.com",
  password: "Str0ng!Pass",
});

// Every subsequent request includes the session cookie automatically
const { data: me } = await client.get("/auth/me");
console.log("Signed in as", me.email, me.roles);

// Logout when done
// await client.post("/auth/logout");
```

Rate limits: login failures are bounded (30 per IP per 15 min; 10 per account
per 15 min). Successful logins do not consume budget.

## Step 3 — Make your first authenticated request

```js
const { data: users } = await client.get("/admin/users");   // requires factor_admin
// or
const { data: debtors } = await client.get("/debtors");
const { data: products } = await client.get("/products");
```

## Step 4 — Retrieve master data

```js
const [debtors, suppliers, products, skuMasters] = await Promise.all([
  client.get("/debtors"),
  client.get("/suppliers"),
  client.get("/products"),
  client.get("/sku-masters/category"),
]);
```

SKU master types: `category`, `gender`, `color`, `size`.

## Step 5 — Create customers and suppliers

Customer:
```js
const { data: debtor } = await client.post("/debtors", {
  name: "Acme Trading Pvt Ltd",
  contactName: "Ramesh Kumar",
  contactEmail: "ramesh@acme.com",
  gstin: "29ABCDE1234F1Z5",
  city: "Bengaluru",
  state: "Karnataka",
  customerType: "Dealer",
  paymentTermsType: "credit",
  paymentTermsDays: 30,
  creditLimit: 500000,
  enforceCreditLimit: true,
});
```

Supplier:
```js
const { data: supplier } = await client.post("/suppliers", {
  companyName: "Fabric Mills Ltd",
  contactName: "Supplier Contact",
  contactEmail: "contact@fabricmills.com",
  gstin: "27FGHIJ6789K1Z4",
  city: "Surat",
  state: "Gujarat",
});
```

## Step 6 — Manage products and inventory

Create a product hierarchy (parent → colour → size variants):
```js
const { data: hierarchy } = await client.post("/products/create-hierarchy", {
  categoryMasterId: "<category-master-id>",
  genderMasterId: "<gender-master-id>",
  model: "RUN-100",
  name: "Running Shoe",
  colorMasterIds: ["<black-color-id>"],
  sizeMasterIds: ["<size-42-id>"],
  unitCost: 400,
  unitPrice: 800,
  mrp: 999,
  gstRate: 12,
  hsnCode: "6403",
});
```

Add stock manually:
```js
await client.post("/stock-movements", {
  productId: hierarchy.variants[0].id,
  quantity: 100,
  direction: "in",
  reason: "Opening stock",
  notes: "Initial warehouse receipt",
});
```

Check available stock before promising:
```js
const { data: check } = await client.get(
  `/api/goods-sales-orders/${soId}/stock-check`
);
if (!check.sufficient) {
  // handle short lines
}
```

## Step 7 — Create sales and purchase transactions

Sales order:
```js
const { data: so } = await client.post("/api/goods-sales-orders", {
  customerId: debtor.id,
  customerName: debtor.name,
  lines: [{
    productId: hierarchy.variants[0].id,
    orderedQty: 5,
    unitPrice: 800,
  }],
});
```

Warehouse sign-off (operations role):
```js
await client.post(`/api/goods-sales-orders/${so.id}/warehouse-approve`, {
  action: "approve",
  stockStatus: "reserved",
});
```

Checker confirmation + client email:
```js
await client.post(`/api/goods-sales-orders/${so.id}/checker-approve`, {
  action: "approve",
});
```

Client accepts via public token link (the customer clicks the emailed link):
```js
await client.post(`/api/approvals/${token}`, {
  decision: "approved",
  comments: "",
});
```

Create invoice:
```js
const { data: invoice } = await client.post("/api/invoices", {
  debtorId: debtor.id,
  goodsSalesOrderId: so.id,
  lines: [{
    productId: hierarchy.variants[0].id,
    quantity: 5,
    unitPrice: 800,
  }],
  issueDate: "2026-12-08",
  dueDate: "2026-12-22",
});
```

Issue + IRN:
```js
await client.post(`/api/invoices/${invoice.id}/issue`);
await client.post(`/api/invoices/${invoice.id}/irn`, {
  irn: "<64-hex-IRN-from-Tally>",
  ewbNumber: "<EWB-number>",
  source: "manual",
});
```

Dispatch:
```js
const { data: dispatch } = await client.post("/api/goods-dispatches", {
  goodsSalesOrderId: so.id,
  lines: [{ productId: hierarchy.variants[0].id, dispatchedQty: 5 }],
});
await client.post(`/api/goods-dispatches/${dispatch.id}/confirm`);
await client.post(`/api/goods-dispatches/${dispatch.id}/shipping-status`, {
  status: "dispatched",
});   // debits stock
```

Purchase order (procurement):
```js
const { data: po } = await client.post("/api/goods-purchase-orders", {
  supplierId: supplier.id,
  lines: [{
    productId: "<product-id>",
    orderedQty: 100,
    unitPrice: 400,
  }],
});
// submit for checker approval
await client.put(`/api/goods-purchase-orders/${po.id}`, { status: "pending_review" });
// two checkers approve via /checker-approve
```

Purchase invoice:
```js
const { data: pi } = await client.post("/api/purchase-invoices", {
  vendorId: supplier.id,
  invoiceNumber: "SUPP-001",
  goodsPurchaseOrderId: po.id,
  lines: [{ productId: "...", invoiceQty: 100, unitPrice: 400, gstRate: 18 }],
});
```

## Step 8 — Track order and invoice statuses

```js
const { data: invoices } = await client.get("/api/invoices");
// find by status
const open = invoices.filter(i => !["paid","cancelled","rejected"].includes(i.status));

const { data: dispatch } = await client.get(`/api/goods-dispatches/${dispatchId}`);
dispatch.shippingStatus // picking | packed | awaiting_pick | dispatched | in_transit | delivered
```

Timeline:
```js
const { data: { entries, notifications } } = await client.get(
  `/api/timeline/sales_invoice/${invoiceId}`
);
```

## Step 9 — Handle errors

Error responses are `{ error: "<message>" }` with an HTTP status code:

| Status | Meaning |
|---|---|
| 400 | Validation / business-rule failure |
| 401 | Not authenticated / invalid or expired token |
| 403 | Forbidden (insufficient role) |
| 404 | Resource not found |
| 409 | Conflict (duplicate SKU/invoice, already approved, etc.) |
| 413 | Request body / file too large |
| 415 | Unsupported file type |
| 429 | Rate limited |
| 500 | Internal server error (generic message; detail logged server-side) |

Axios error handling:
```js
try {
  await client.post("/api/invoices", body);
} catch (err) {
  if (err.response) {
    console.error(err.response.status, err.response.data.error);
    if (err.response.status === 429) {
      // respect retry-after, back off
    }
  } else {
    console.error("Network error", err.message);
  }
}
```

## Step 10 — Synchronize data

- Poll list endpoints for changes (no webhook infrastructure for platform data).
- Amazon: `POST /api/amazon/sync` then poll `GET /api/amazon/sync-status`.
- Tally: export XML via `/api/tally/transactions/export`, import into Tally,
  then confirm via `/api/tally/batches/:id/confirm-import`; reverse-import via
  `/api/tally/reverse-import/parse` + `/commit`.

## Step 11 — Implement retry logic

- Idempotent retries: dispatch confirm, GRN confirm, and approval-token
  responses are atomic (conditional updates); retrying is safe.
- Non-idempotent writes (create invoice, create PO) should be retried only
  after confirming the first call failed (check GET before re-POSTing).
- Rate-limit 429: wait and retry with exponential backoff.

## Step 12 — Maintain integration reliability

- Store the session cookie; re-login on 401.
- Use `?scope=all` on list endpoints only with `factor_admin` to read the whole
  portfolio.
- Respect read caps: large list responses are bounded (max 400 scan pages /
  200,000 items); page through where supported (`?limit`, `?startKey` on
  Amazon inventory/listings).
- Files: upload via `POST /api/upload` (15 MB max, magic-byte validated),
  download via `GET /api/upload/*/url` (signed URL, 120s TTL).
- Never log or store the JWT secret, SMTP credentials, or AWS keys.
