# API Reference — Warehouse (Dispatches, Locations, Transfers, Allocations)

Base paths: `/api/goods-dispatches/*`, `/api/stock-locations/*`,
`/api/stock-summary`, `/api/stock-transfers/*`,
`/api/marketplace-allocations/*`.

## Goods Dispatches

See `sales.md` for the full dispatch reference. Summary of warehouse-relevant
endpoints:

| Method | Path | Purpose |
|---|---|---|
| GET | `/goods-dispatches` | List all dispatches |
| GET | `/goods-dispatches/:id` | Get a dispatch |
| POST | `/goods-dispatches` | Create DRAFT dispatch (no stock) |
| PUT | `/goods-dispatches/:id` | Edit DRAFT only |
| DELETE | `/goods-dispatches/:id` | Delete DRAFT only |
| POST | `/goods-dispatches/:id/confirm` | Confirm → released for picking |
| POST | `/goods-dispatches/:id/cancel` | Cancel (reverses stock if debited) |
| POST | `/goods-dispatches/:id/submit-to-finance` | Submit packing+transport to Finance |
| POST | `/goods-dispatches/:id/send-back` | Finance returns for correction |
| POST | `/goods-dispatches/:id/shipping-status` | Pipeline: picking→packed→awaiting_pick→dispatched(stock-out)→in_transit→delivered |
| POST | `/goods-dispatches/:id/deliver` | Record per-line delivery |
| POST | `/goods-dispatches/:id/return` | Record returns, credit stock |
| GET | `/goods-dispatches/:id/packing-slip` | Packing slip PDF |
| GET | `/goods-dispatches/:id/pdf` | Alias for packing slip |

Pipeline stages: `picking` → `packed` → `awaiting_pick` → `dispatched` →
`in_transit` → `delivered`. Forward-only; backwards moves rejected. `dispatched`
is the only stage that debits inventory (once, idempotent). `awaiting_pick` is
the Finance handoff and requires transporter details.

## Stock Locations

See `products-inventory.md`. Endpoints:

| Method | Path |
|---|---|
| GET | `/stock-locations` |
| GET | `/stock-locations/:id` |
| POST | `/stock-locations` |
| PUT | `/stock-locations/:id` |
| DELETE | `/stock-locations/:id` |

Every client always has a default Central Warehouse (auto-created on first
list if missing). All GRN stock-in and dispatch stock-out use the Central
Warehouse by default.

## Stock Summary

### GET /stock-summary

**Purpose:** Location-wise stock breakdown and total company stock for every
active product. Marketplace reservations are subtracted from available stock.

**Auth:** JWT

**Query parameters:**
| Parameter | Type | Description |
|---|---|---|
| productId | string | No |

**Success response (200):** Array of
`{ productId, sku, name, totalCompanyStock, reservedStock, availableStock,
locationBreakdown: [{ locationId, locationName, locationType, quantity,
reservedQuantity, availableQuantity }] }`.

**Database entities:** `StockMovement`, `StockLocation`, `Product`,
`MarketplaceAllocation`

## Stock Transfers

### POST /stock-transfers

**Purpose:** Create a stock transfer between two locations. Creates two stock
movements (source out + destination in) linked by `transferId`. Total company
stock does not change. Marketplace reservations are a hard hold.

**Auth:** JWT

**Request body:**
| Field | Type | Required | Description |
|---|---|---|---|
| sourceLocationId | string | Yes | |
| destinationLocationId | string | Yes | Must differ from source |
| productId | string | Yes | |
| quantity | number | Yes | > 0 |
| notes | string | No | |
| transitMode | boolean | No | If true, destination movement created later on receive |
| movementDate | string | No | |

**Success response (201):**
```json
{
  "transferId": "...",
  "transferNumber": "TRF-XXXXXXXX",
  "sourceMovement": { ... },
  "destinationMovement": { ... } | null,
  "message": "..."
}
```

**Errors:**
- `400` — missing fields, same location, product not found, insufficient
  un-reserved stock at source

### POST /stock-transfers/:transferId/receive

**Purpose:** Receive a transfer in transit. Creates the destination
stock-in movement.

**Auth:** JWT

**Path parameters:**
| Parameter | Type | Description |
|---|---|---|
| transferId | string | |

**Request body:**
| Field | Type | Required | Description |
|---|---|---|---|
| destinationLocationId | string | Yes | |
| productId | string | No | Defaults to source movement product |
| quantity | number | No | Defaults to source movement quantity |

**Success response (201):** Destination movement.

**Errors:**
- `404` — transfer not found / not dispatched
- `400` — already received

**Database entities:** `StockMovement`, `Product`, `StockLocation`,
`MarketplaceAllocation`

## Marketplace Allocations

Reserve on-hand stock for a marketplace channel. Active reservations are
deducted from available stock in `/stock-summary`.

### GET /marketplace-allocations

**Purpose:** List stock reserved per marketplace.

**Auth:** JWT

### POST /marketplace-allocations

**Purpose:** Reserve stock. Validates sufficient un-reserved stock at the
source location.

**Auth:** JWT

**Request body:**
| Field | Type | Required | Description |
|---|---|---|---|
| marketplace | string | Yes | `amazon`, `flipkart`, `myntra`, `ajio`, `shopify`, `meesho` |
| productId | string | Yes | |
| quantity | number | Yes | > 0 |
| sourceLocationId | string | No | Defaults to Central Warehouse |
| notes | string | No | |

**Success response (201):** Created `MarketplaceAllocation` (with
`allocationNumber`).

### POST /marketplace-allocations/:id/reverse

**Purpose:** Release a reservation.

**Auth:** JWT

### POST /marketplace-allocations/consume

**Purpose:** Decrement reserved stock when a marketplace order is fulfilled.
Raises `marketplace_out_of_stock` alerts for depleted reservations.

**Auth:** JWT

**Request body:**
| Field | Type | Required | Description |
|---|---|---|---|
| marketplace | string | Yes | |
| quantity | number | Yes | > 0 |
| productId | string | No | |
| sku | string | No | |

**Success response (200):**
```json
{ "consumed": 5, "depletedAllocations": [...], "alertsRaised": 1 }
```

**Database entities:** `MarketplaceAllocation`, `Alert`, `Product`,
`StockMovement`, `StockLocation`
