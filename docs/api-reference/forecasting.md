# API Reference — Forecasting

Base paths: `/api/forecast`, `/api/forecast-variables/*`.

Demand forecasting is computed from stock movements and product data via
`src/services/forecast-service.ts`. Forecasts are recomputed on startup for
every client with inventory data, after stock movements, and on demand.

### GET /forecast

**Purpose:** Return products and stock movements for the forecast view.

**Auth:** JWT

**Success response (200):**
```json
{ "products": [ ... ], "movements": [ ... ] }
```

**Database entities:** `Product`, `StockMovement`

---

### GET /forecast-variables

**Purpose:** Return persisted forecast snapshots for all active products.
Auto-triggers a daily recompute if today's forecast is stale.

**Auth:** JWT

**Query parameters:** None

**Success response (200):**
```json
{
  "computedDate": "2026-12-08",
  "wasRecomputed": true,
  "snapshots": [
    { "id": "...", "clientId": "...", "productId": "...", "computedDate": "...", "forecast": { ... } }
  ],
  "products": [ ... ]
}
```

Each snapshot's `forecastJson` is parsed into the `forecast` object.

**Database entities:** `ForecastVariable`, `Product`

---

### POST /forecast-variables/recompute

**Purpose:** Manually trigger a full forecast recompute for the client.

**Auth:** JWT

**Success response (200):**
```json
{
  "computedDate": "2026-12-08",
  "count": 42,
  "message": "Forecasts recomputed for 42 products on 2026-12-08"
}
```

**Database entities:** `ForecastVariable`
