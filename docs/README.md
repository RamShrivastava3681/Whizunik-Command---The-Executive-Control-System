# Whizunik Command Platform — API Documentation

This is the complete, production-grade API reference for the Whizunik Command Platform
(backend service name: `insight-factor-backend`). It documents every backend
route, data model, workflow, integration, and security control as implemented
in the source code.

> **How this documentation was produced:** Every endpoint, schema, and behavior
> described here was inspected directly in the backend source code
> (`backend/src/`). No endpoint behavior was assumed or invented. Where an
> endpoint has an incomplete or partial implementation, that is noted.

## What the platform does

The Whizunik Command Platform is a multi-tenant (shared-DB, role-gated) business
operations backend built on Node.js, Express, TypeScript, and Amazon DynamoDB.
It manages the full purchase-to-pay and order-to-cash cycle:

- **Catalogue:** Products with parent → colour → size SKU hierarchies, HSN/GST
  taxonomy, and multiple price tiers.
- **Parties:** Customers (debtors), suppliers, vendors, transporters with
  structured payment terms and credit limits.
- **Sales:** Sales orders (proforma → SO → client acceptance → invoice → IRN/e-Way
  Bill → dispatch → delivery).
- **Procurement:** Purchase orders (proforma → PO → two-checker approval → GRN
  → purchase invoice → payment).
- **Inventory:** Stock movements, GRN stock-in, dispatch stock-out, returns,
  transfers, adjustments, marketplace allocations.
- **Finance:** Cash accounts, expected inflows/outflows, commitments, recurring
  expenses, marketplace settlements, cash-flow forecasting (daily/weekly/monthly),
  bank reconciliation, bulk payments (FIFO / two-pass FIFO), chart of accounts,
  journals, balance sheet and P&L reports.
- **Marketplace integrations:** Amazon SP-API (orders, SKU mapping, invoices,
  fulfilment, returns, refunds, settlements, exceptions, sync status), Flipkart,
  Myntra (outbound + dashboard), Shopify and AJIO (shared channel dashboard).
- **Compliance:** Tally ERP 9 XML export/import (masters + transactions), e-Way
  Bill lifecycle, GST computation.

## Documentation map

| Section | File | Contents |
|---|---|---|
| Architecture | `architecture/system-overview.md` | Tech stack, request flow, middleware stack, base URLs, versioning |
| Database | `architecture/database-architecture.md` | Single-table DynamoDB design, keys, GSIs, entity types |
| Authentication | `authentication/authentication-guide.md` | JWT, cookies, roles, permissions, login/logout |
| API Reference | `api-reference/index.md` | Endpoint index by module |
| API Reference | `api-reference/authentication.md` | Auth endpoints |
| API Reference | `api-reference/users.md` | User & admin management |
| API Reference | `api-reference/customers.md` | Debtors / customers |
| API Reference | `api-reference/suppliers.md` | Suppliers & vendors |
| API Reference | `api-reference/products-inventory.md` | Products, SKU masters, stock movements |
| API Reference | `api-reference/sales.md` | Sales orders, invoices, dispatches |
| API Reference | `api-reference/procurement.md` | Purchase orders, purchase invoices, GRN, returns |
| API Reference | `api-reference/warehouse.md` | Dispatches, stock locations, transfers |
| API Reference | `api-reference/finance.md` | Cash flow, advances, expenses, journals, COA |
| API Reference | `api-reference/forecasting.md` | Demand forecasting |
| API Reference | `api-reference/marketplaces.md` | Amazon, Flipkart, Myntra, Shopify, AJIO |
| API Reference | `api-reference/other-modules.md` | Tally, reports, CRM, alerts, submissions, NOA, uploads |
| Workflows | `workflows/sales-workflow.md` | Order → proforma → invoice → dispatch |
| Workflows | `workflows/procurement-workflow.md` | PO → GRN → PI → payment |
| Workflows | `workflows/inventory-workflow.md` | Stock allocation → picking → dispatch |
| Workflows | `workflows/marketplace-workflow.md` | Marketplace order sync → fulfilment |
| Integrations | `integrations/integration-guide.md` | Step-by-step developer integration guide |
| Security | `security/security-overview.md` | Authz, validation, CORS, rate limits, audit |
| Examples | `examples/curl-examples.md` | cURL examples |
| Examples | `examples/javascript-examples.md` | Fetch examples |
| Examples | `examples/axios-examples.md` | Axios examples |
| Schemas | `schemas/data-models.md` | All DynamoDB entities |
| Errors | `errors/error-reference.md` | HTTP status codes, error formats |
| OpenAPI | `openapi/openapi.yaml` | Machine-readable OpenAPI 3.1 spec |

## Base URL

All API paths are mounted under `/api`. The health check is at `/health`
(without the `/api` prefix).

- Development: `http://localhost:4040`
- Production: set via `APP_URL` / `CORS_ORIGIN` environment variables (no
  production URL is hard-coded in the repo)

Example full URL: `http://localhost:4040/api/auth/login`

## Content types

- Request bodies: `application/json` (snake_case keys accepted; the backend
  transforms to camelCase internally)
- File uploads: `multipart/form-data` (field name `file`, 15 MB max)
- Responses: `application/json` (camelCase keys; reports endpoints return
  snake_case per the response transform middleware)
- PDF/XML downloads: `application/pdf` / `application/xml`

## Authentication

Nearly all endpoints require a valid JWT session. The token is delivered as an
`httpOnly`, `SameSite=Strict` cookie (`auth_token`) and may also be sent as an
`Authorization: Bearer <token>` header for API clients. Public token-based
endpoints (approval links, NOA pages, debtor reminders) use a one-time URL token
instead of a JWT.

See `authentication/authentication-guide.md` for full details.

## Rate limits

Limits are per-source-IP, in-memory (single instance). Failed auth attempts
consume budget; successful ones do not.

| Limiter | Window | Limit |
|---|---|---|
| Login (failed) | 15 min | 30 |
| Login per account (failed) | 15 min | 10 |
| Signup | 60 min | 10 |
| Public token endpoints | 15 min | 60 |
| Authenticated API backstop | 60 sec | 1000 |

Slow-down throttling applies to repeated failed login attempts.

## Conventions

- Dates are ISO 8601 (`YYYY-MM-DD` or full timestamps).
- Money is in INR, stored as numbers with 2 decimal places.
- `clientId` is the authenticated user's id (shared-DB mode: all users see the
  same portfolio; `effectiveListScope` returns `undefined` so list handlers read
  across the whole table).
- SKU uniqueness is enforced globally across the catalogue, not per user.
- Document numbers use the `ADV-<FY>-<TYPE>-NNN` series.

## OpenAPI specification

A machine-readable OpenAPI 3.1 specification is provided at
`openapi/openapi.yaml`. It covers every registered route. See the OpenAPI file
header for validation instructions.

## Support

This documentation is analysis-only; no application code, database structure, or
production configuration was modified while producing it. For questions about
behavior not covered here, inspect the corresponding source file under
`backend/src/` (routes, services, models, middleware).
