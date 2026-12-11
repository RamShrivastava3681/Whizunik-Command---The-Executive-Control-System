# System Overview

## Platform introduction

The Whizunik Command Platform backend (`insight-factor-backend`) is a Node.js/Express
application written in TypeScript. It is a shared-database, role-based business
operations platform that manages the full purchase-to-pay and order-to-cash
cycle for a wholesale/e-commerce operation.

## Purpose and core functionality

Core business domains implemented:

1. **Authentication & user management** — signup, login, JWT session cookies,
   role-based access control (RBAC), super-admin user provisioning.
2. **Catalogue management** — products with tiered SKU hierarchies
   (parent → colour → size variant), HSN/GST codes, multiple price tiers,
   reorder levels.
3. **Customer (debtor) management** — customers with structured payment terms,
   credit limits, GSTIN/PAN, addresses.
4. **Supplier/vendor management** — suppliers with payment terms and contact
   details.
5. **Sales cycle** — sales orders → client acceptance → advance proforma /
   sales invoice → IRN/e-Way Bill → dispatch → delivery → customer returns.
6. **Procurement cycle** — purchase proformas → purchase orders → two-checker
   approval → supplier dispatch → GRN → purchase invoice → payment → supplier
   returns/debit notes.
7. **Inventory management** — stock movements (GRN in, dispatch out, returns,
   adjustments, transfers), stock locations, marketplace allocations.
8. **Finance & treasury** — cash accounts, expected inflows/outflows, purchase
   commitments, recurring expenses, marketplace settlements, cash-flow
   forecasting, bank reconciliation, bulk payments, chart of accounts, journals,
   balance sheet, P&L.
9. **Compliance & documents** — Tally ERP 9 XML export/import, e-Way Bill
   lifecycle, invoice PDFs, packing slips, NOA (Notice of Assignment).
10. **Marketplace integrations** — Amazon SP-API, Flipkart, Myntra, Shopify,
    AJIO dashboards and sync.
11. **Reporting** — sales invoices, purchase invoices, aging, debtors, suppliers,
    advances, expenses, inventory, portfolio, balance sheet, P&L.

## System architecture

The backend is a single monolithic Express application (`src/server.ts`)
serving a REST API. Data is stored in a single Amazon DynamoDB table using a
single-table design (`src/dynamodb.ts`). File attachments go to Amazon S3
(`src/s3.ts`). Outbound email goes through SMTP (`src/email.ts`). Background
processes run at startup:

- Invoice due-date reminder scheduler (hourly)
- Workflow overdue/escalation reminder scheduler (hourly)
- Scheduled Amazon SP-API sync (every 15 minutes)
- Forecast recompute for all clients with inventory data (on startup)

### Request flow

```
Client → [CORS] → [cookie-parser] → [express.json] → [requestLogger]
  → [sanitizeInput] → [snake_case↔camelCase transform] → [/api router]
    → [csrfOriginGuard] → [apiLimiter (rate limit)] → [noStore]
      → route-specific middleware (authMiddleware, requireRole, etc.)
        → controller (inline handler in routes/index.ts or mounted sub-router)
          → model (DynamoDB CRUD via src/dynamodb.ts)
            → response (JSON, or PDF/XML/binary for document endpoints)
```

### Middleware stack (in order)

1. `helmet` — security headers (CSP, HSTS in production, referrer policy, etc.)
2. `cors` — configured origins, credentials enabled
3. `cookie-parser` — reads httpOnly session cookie
4. `express.json` / `express.urlencoded` — body parsing (5 MB JSON default;
   50 MB for Tally XML imports; 100 kb urlencoded)
5. `requestLogger` — structured access log (tokens/headers redacted)
6. `sanitizeInput` — prototype-pollution key stripping
7. `snakeCaseToCamelCase` / `camelCaseToSnakeCase` — field-name transformation
8. Per-route group: `csrfOriginGuard` → `apiLimiter` → `noStore` → routes

### Trust proxy

`app.set("trust proxy", …)` only trusts `127.0.0.1` / `::1` peers, so rate
limiting sees the real client IP behind nginx, not a shared loopback bucket.

## Backend technology stack

| Layer | Technology | Version |
|---|---|---|
| Runtime | Node.js | 20.x |
| Framework | Express | 4.21.2 |
| Language | TypeScript | 5.3.3 |
| Database | Amazon DynamoDB (single-table) | AWS SDK v3 |
| File storage | Amazon S3 | AWS SDK v3 |
| Auth | JWT (jsonwebtoken) + bcryptjs | 9.0.2 / 2.4.3 |
| Validation | zod (select routes) | 3.22.0 |
| File upload | multer (memory storage) | 1.4.5-lts.1 |
| Email | nodemailer | 9.0.4 |
| PDF | pdfkit | 0.19.1 |
| XML parsing | pdf-parse, xlsx | 2.4.5 / 0.18.5 |
| Rate limiting | express-rate-limit, express-slow-down | 7.4.0 / 2.0.3 |
| Testing | vitest | 4.1.11 |
| Dev server | tsx | 4.7.0 |

## API architecture

- All API routes are mounted under `/api` in `src/routes/index.ts`.
- Sub-routers are mounted for Amazon (`/amazon/…`), Flipkart (`/flipkart/…`),
  Myntra (`/myntra/…`), marketplace channels (`/channels/…`), cash flow
  (`/cash-flow/…`), e-Way Bill (`/eway-bill-credentials`, `/eway-bills`),
  reports (`/reports/…`), bulk payments (`/bulk-payments/…`), and Tally
  (`/tally/…`).
- Health check: `GET /health` (public, no cache).
- 404 handler returns `{ error: "Not found" }`.
- Centralized error handler returns generic `{ error: "Internal server error" }`
  for 500s; detailed errors are logged server-side.

## Base URLs

No production base URL is hard-coded. Configuration comes from environment
variables:

- `PORT` — default `4040`
- `APP_URL` — default `http://localhost:3000` (used for NOA/approval links)
- `CORS_ORIGIN` — comma-separated allowed browser origins
  (default `http://localhost:3000,http://localhost:8080`; dev adds
  `localhost:5173` etc.)

Example development base URL: `http://localhost:4040`

## API versioning strategy

There is no explicit API version in the URL path (no `/v1/` prefix). Versioning
is implicit through the codebase; breaking changes would require coordination
with the frontend. Document endpoints (PDF/XML) are versioned by content, not
by path.

## Supported content types

- `application/json` — standard request/response bodies
- `multipart/form-data` — file uploads (`POST /upload`, `POST /document-extract`)
- `application/pdf` — invoice, proforma, sales order, purchase order, packing
  slip, dispatch PDF downloads
- `application/xml` — Tally ERP 9 import/export XML, e-Way Bill XML
- `text/csv` — Tally batch manifests and error reports

## Request and response conventions

- Request bodies may use `snake_case` keys; the transform middleware converts
  them to `camelCase` before handlers run.
- JSON responses use `camelCase` keys. The reports module returns `snake_case`
  keys (documented per endpoint).
- Error responses are `{ error: "<message>" }` with an appropriate HTTP status
  code.
- Success responses return the created/updated resource object directly, or
  `{ success: true, … }` for delete/void operations.
- Timestamps are ISO 8601 UTC strings.
- Money values are plain JSON numbers (INR).
