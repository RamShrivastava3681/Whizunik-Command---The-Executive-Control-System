# API Reference — Suppliers & Vendors

Base paths: `/api/suppliers` and `/api/vendors`. Suppliers are the current
supplier master; Vendors are a legacy supplier master. Both are used across
purchase documents.

## Suppliers

### GET /suppliers

**Purpose:** List all suppliers.

**Auth:** JWT

**Success response (200):** Array of `Supplier` records.

**Errors:**
- `500` — `{ error: err.message }`

**Database entities:** `Supplier`

---

### POST /suppliers

**Purpose:** Create a supplier.

**Auth:** JWT

**Request body:** Partial `Supplier` record. Key fields include `companyName`,
`contactName`, `contactEmail`, `contactPhone`, `gstin`, `panCardNo`, `city`,
`state`, `country`, `paymentTermsDays`, `creditLimit`, `status`, `notes`.

**Success response (201):** Created `Supplier` record.

**Errors:**
- `500` — `{ error: err.message }`

---

### PUT /suppliers/:id

**Purpose:** Update a supplier.

**Auth:** JWT

**Path parameters:**
| Parameter | Type | Description |
|---|---|---|
| id | string | Supplier id |

**Success response (200):** Updated `Supplier` record.

**Errors:**
- `500` — `{ error: err.message }`

---

### DELETE /suppliers/:id

**Purpose:** Delete a supplier and cascade-delete related documents.

**Auth:** JWT + `requireAdmin` (`factor_admin`)

**Path parameters:**
| Parameter | Type | Description |
|---|---|---|
| id | string | Supplier id |

**Success response (200):**
```json
{ "success": true, "deleted": <cascade result> }
```

**Errors:**
- `404` — `{ error: "Supplier not found" }`
- `500` — `{ error: err.message }`

**Database entities:** `Supplier` + cascaded entities

---

### GET /suppliers/:id/credits

**Purpose:** Get available supplier credit from unapplied debit notes.

**Auth:** JWT

**Path parameters:** `id` (supplier id)

**Success response (200):** Result of `listSupplierCredits(clientId, supplierId)`.

**Database entities:** `CreditDebitNote`

---

## Vendors (legacy supplier master)

### GET /vendors

**Purpose:** List all vendors (legacy suppliers).

**Auth:** JWT

**Success response (200):** Array of `Vendor` records.

### POST /vendors

**Purpose:** Create a vendor.

**Auth:** JWT

**Request body:** Vendor fields + `clientId` (set server-side to user id).

**Success response (201):** Created `Vendor` record.

### PUT /vendors/:id

**Purpose:** Update a vendor.

**Auth:** JWT

### DELETE /vendors/:id

**Purpose:** Delete a vendor and cascade-delete related documents.

**Auth:** JWT + `requireAdmin`

**Success response (200):**
```json
{ "success": true, "deleted": <cascade result> }
```

**Database entities:** `Vendor`

---

## Supplier name resolution

Purchase documents resolve supplier display names by checking `Supplier`
first, then `Vendor` (legacy). The `resolveSupplierName(id)` helper is used
internally on purchase invoices and proformas.

**Database entities involved across this module:** `Supplier`, `Vendor`

**Related endpoints:**
- `POST /purchase-invoices` (links `vendorId`)
- `POST /goods-purchase-orders` (links `supplierId`)
- `GET /reports/suppliers`
