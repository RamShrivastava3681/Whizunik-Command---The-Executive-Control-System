# API Reference — Customers (Debtors)

Base path: `/api/debtors`. Debtors are the platform's customers (buyers). All
endpoints require JWT. In shared-database mode, all users see all debtors.

## GET /debtors

**Purpose:** List all customers.

**Auth:** JWT

**Query parameters:** None

**Success response (200):** Array of `Debtor` records.

**Errors:**
- `500` — `{ error: err.message }`

**Database entities:** `Debtor`

---

## GET /debtors/:id

**Purpose:** Get a single customer by id.

**Auth:** JWT

**Path parameters:**
| Parameter | Type | Description |
|---|---|---|
| id | string | Debtor id |

**Success response (200):** `Debtor` record.

**Errors:**
- `404` — `{ error: "Not found" }`
- `500` — `{ error: err.message }`

---

## POST /debtors

**Purpose:** Create a new customer. On creation, a default
`DebtorPaymentTerm` is auto-created from the legacy single-term fields so every
customer satisfies "terms are mandatory". Failures in term creation do not
rollback the debtor.

**Auth:** JWT

**Request body:** Partial `Debtor` + `name` (required). Key fields:

| Field | Type | Required | Validation |
|---|---|---|---|
| name | string | Yes | Customer name |
| industry | string | No | |
| billingAddress | string | No | |
| shippingAddress | string | No | |
| billingAddresses | array | No | Array of `{label, address, city, state, postalCode}` |
| shippingAddresses | array | No | Array of address objects |
| city | string | No | |
| country | string | No | Defaults to "India" |
| state | string | No | |
| postalCode | string | No | |
| phone | string | No | |
| website | string | No | |
| contactName | string | No | |
| contactEmail | string | No | |
| contactDesignation | string | No | |
| contactPhone | string | No | |
| salesmanName | string | No | |
| salesmanPhone | string | No | |
| salesmanEmail | string | No | |
| customerType | string | No | `Dealer`, `Distributor`, `Retailer`, `Defence`, `Others` |
| paymentTermsDays | number | No | Default 30 |
| paymentTermsType | string | No | `credit`, `advance_full`, `advance_partial`, `on_delivery` |
| advancePct | number | No | 1–99 for partial advance |
| creditLimit | number | No | Credit limit for dispatch gating |
| enforceCreditLimit | boolean | No | Default: true when limit > 0 |
| gstin | string | No | 15-digit GSTIN |
| panCardNo | string | No | PAN |
| stateCode | string | No | 2-digit state code (derived from GSTIN) |
| documents | array | No | `{path, name, type?, size?, uploaded_at?}` |
| notes | string | No | |
| defaultPaymentTermId | string | No | |

**Example request:**
```http
POST /api/debtors
Content-Type: application/json

{
  "name": "Acme Trading Pvt Ltd",
  "contactName": "Ramesh Kumar",
  "contactEmail": "ramesh@acme.com",
  "contactPhone": "+91-9876543210",
  "gstin": "29ABCDE1234F1Z5",
  "city": "Bengaluru",
  "state": "Karnataka",
  "country": "India",
  "postalCode": "560001",
  "customerType": "Dealer",
  "paymentTermsType": "advance_partial",
  "advancePct": 30,
  "paymentTermsDays": 45,
  "creditLimit": 500000,
  "enforceCreditLimit": true
}
```

**Success response (201):** Created `Debtor` record (includes auto-generated
`debtorCode` like `BUY-XXXXXX`).

**Errors:**
- `500` — `{ error: err.message }`

**Database entities:** `Debtor`, `DebtorPaymentTerm` (auto-created default)

**Related endpoints:**
- `GET /debtors/:id/payment-terms`, `POST /debtors/:id/payment-terms`
- `GET /reports/debtors`

---

## PUT /debtors/:id

**Purpose:** Update a customer.

**Auth:** JWT

**Path parameters:**
| Parameter | Type | Description |
|---|---|---|
| id | string | Debtor id |

**Request body:** Same fields as create (subset allowed). `customerType` is
normalized; `creditLimit` and `enforceCreditLimit` are normalized.

**Success response (200):** Updated `Debtor` record.

**Errors:**
- `404` — `{ error: "Not found" }` (from model layer)
- `500` — `{ error: err.message }`

---

## DELETE /debtors/:id

**Purpose:** Delete a customer and cascade-delete related documents (via
`cascadeDeleteCustomer`).

**Auth:** JWT + `requireAdmin` (`factor_admin`)

**Path parameters:**
| Parameter | Type | Description |
|---|---|---|
| id | string | Debtor id |

**Success response (200):**
```json
{ "success": true, "deleted": <cascade result> }
```

**Errors:**
- `404` — `{ error: "Customer not found" }`
- `500` — `{ error: err.message }`

**Database entities:** `Debtor` + cascaded entities

---

## Debtor payment terms

### GET /debtors/:id/payment-terms

List all payment terms for a customer.

**Auth:** JWT

**Path parameters:** `id` (debtor id)

**Success response (200):** Array of `DebtorPaymentTerm` records.

### POST /debtors/:id/payment-terms

Create a payment term for a customer. If `isDefault`, sets it as the
customer's default term.

**Auth:** JWT

**Path parameters:** `id`

**Request body:** `DebtorPaymentTerm` fields:
`paymentTermsType`, `paymentTerms`, `advancePct`, `balancePct`,
`balanceDueDays`, `dispatchCondition`, `isDefault`.

**Success response (201):** Created term.

### PUT /debtors/:id/payment-terms/:termId

Update a payment term. If `isDefault`, sets as default.

**Auth:** JWT

**Path parameters:** `id`, `termId`

### POST /debtors/:id/payment-terms/:termId/set-default

Set a term as the customer's default.

**Auth:** JWT

### DELETE /debtors/:id/payment-terms/:termId

Delete a payment term.

**Auth:** JWT

**Database entities:** `DebtorPaymentTerm`
