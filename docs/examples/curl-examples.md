# cURL Examples

Base URL: `http://localhost:4040`. All API paths are under `/api`.

## Authentication

### Sign up
```bash
curl -X POST http://localhost:4040/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "integrator@example.com",
    "password": "Str0ng!Pass",
    "companyName": "Integrator Co",
    "contactName": "Integrator User"
  }'
```

### Login (store cookies)
```bash
curl -X POST http://localhost:4040/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"integrator@example.com","password":"Str0ng!Pass"}' \
  -c cookies.txt
```

### Get profile (authenticated, cookie)
```bash
curl -X GET http://localhost:4040/api/auth/me -b cookies.txt
```

### With Bearer token instead of cookie
```bash
curl -X GET http://localhost:4040/api/auth/me \
  -H "Authorization: Bearer <JWT_TOKEN>"
```

### Logout
```bash
curl -X POST http://localhost:4040/api/auth/logout -b cookies.txt -c cookies.txt
```

---

## Customers (debtors)

### List customers
```bash
curl -X GET http://localhost:4040/api/debtors -b cookies.txt
```

### Create a customer
```bash
curl -X POST http://localhost:4040/api/debtors \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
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
    "paymentTermsType": "credit",
    "paymentTermsDays": 30,
    "creditLimit": 500000,
    "enforceCreditLimit": true
  }'
```

---

## Products

### List products
```bash
curl -X GET http://localhost:4040/api/products -b cookies.txt
```

### Check if a SKU exists
```bash
curl "http://localhost:4040/api/products/check-sku?sku=ADV-RUN-PRO-BLU-42" -b cookies.txt
```

### Create a product hierarchy (parent → colour → size)
```bash
curl -X POST http://localhost:4040/api/products/create-hierarchy \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "categoryMasterId": "<category-master-id>",
    "genderMasterId": "<gender-master-id>",
    "model": "RUN-100",
    "name": "Running Shoe",
    "colorMasterIds": ["<black-color-id>"],
    "sizeMasterIds": ["<size-42-id>"],
    "unitCost": 400,
    "unitPrice": 800,
    "mrp": 999,
    "gstRate": 12,
    "hsnCode": "6403"
  }'
```

---

## Stock movements

### Add opening stock
```bash
curl -X POST http://localhost:4040/api/stock-movements \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "productId": "<product-id>",
    "quantity": 100,
    "direction": "in",
    "reason": "Opening stock",
    "notes": "Initial warehouse receipt"
  }'
```

### Bulk import movements
```bash
curl -X POST http://localhost:4040/api/stock-movements/bulk \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "productId": "<product-id>",
    "reason": "Stock adjustment",
    "notes": "Bulk import",
    "status": "confirmed",
    "movements": [
      { "date": "2026-12-01", "direction": "in", "quantity": 100 },
      { "date": "2026-12-05", "direction": "out", "quantity": 10 }
    ]
  }'
```

---

## Sales order → invoice → dispatch

### Create a sales order
```bash
curl -X POST http://localhost:4040/api/goods-sales-orders \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "customerId": "<debtor-id>",
    "customerName": "Acme Trading Pvt Ltd",
    "lines": [{
      "productId": "<product-id>",
      "orderedQty": 5,
      "unitPrice": 800
    }]
  }'
```

### Warehouse sign-off
```bash
curl -X POST http://localhost:4040/api/goods-sales-orders/<so-id>/warehouse-approve \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{"action":"approve","stockStatus":"reserved"}'
```

### Checker confirm + send to client
```bash
curl -X POST http://localhost:4040/api/goods-sales-orders/<so-id>/checker-approve \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{"action":"approve"}'
```

### Client accepts via public token (no JWT)
```bash
curl -X POST http://localhost:4040/api/approvals/<token> \
  -H "Content-Type: application/json" \
  -d '{"decision":"approved","comments":""}'
```

### Create a sales invoice
```bash
curl -X POST http://localhost:4040/api/invoices \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "debtorId": "<debtor-id>",
    "goodsSalesOrderId": "<so-id>",
    "lines": [{
      "productId": "<product-id>",
      "quantity": 5,
      "unitPrice": 800
    }],
    "issueDate": "2026-12-08",
    "dueDate": "2026-12-22"
  }'
```

### Issue the invoice
```bash
curl -X POST http://localhost:4040/api/invoices/<invoice-id>/issue -b cookies.txt
```

### Record IRN
```bash
curl -X POST http://localhost:4040/api/invoices/<invoice-id>/irn \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "irn": "<64-hex-irn>",
    "ewbNumber": "<ewb-number>",
    "source": "manual"
  }'
```

### Create a dispatch
```bash
curl -X POST http://localhost:4040/api/goods-dispatches \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "goodsSalesOrderId": "<so-id>",
    "lines": [{ "productId": "<product-id>", "dispatchedQty": 5 }]
  }'
```

### Confirm dispatch
```bash
curl -X POST http://localhost:4040/api/goods-dispatches/<dispatch-id>/confirm -b cookies.txt
```

### Move to dispatched (debts stock)
```bash
curl -X POST http://localhost:4040/api/goods-dispatches/<dispatch-id>/shipping-status \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{"status":"dispatched"}'
```

### Download invoice PDF
```bash
curl -X GET http://localhost:4040/api/invoices/<invoice-id>/pdf \
  -b cookies.txt \
  --output invoice.pdf
```

### Download packing slip
```bash
curl -X GET http://localhost:4040/api/goods-dispatches/<dispatch-id>/packing-slip \
  -b cookies.txt \
  --output packing-slip.pdf
```

---

## Procurement

### Create a purchase invoice
```bash
curl -X POST http://localhost:4040/api/purchase-invoices \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "vendorId": "<supplier-id>",
    "invoiceNumber": "SUPP-001",
    "goodsPurchaseOrderId": "<po-id>",
    "lines": [{
      "productId": "<product-id>",
      "invoiceQty": 100,
      "unitPrice": 400,
      "gstRate": 18
    }]
  }'
```

### Record a purchase invoice payment (treasury)
```bash
curl -X PUT http://localhost:4040/api/purchase-invoices/<pi-id> \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "status": "paid",
    "amountPaid": 47200,
    "paymentReference": "<UTR-reference>"
  }'
```

---

## File upload

### Upload a file (multipart)
```bash
curl -X POST http://localhost:4040/api/upload \
  -H "Content-Type: multipart/form-data" \
  -b cookies.txt \
  -F "file=@invoice.pdf" \
  -F "scope=purchase_invoices"
```

Response: `{ "path": "...", "url": "...", "name": "invoice.pdf", "size": ..., "type": "application/pdf" }`

### Get a signed download URL
```bash
curl -X GET "http://localhost:4040/api/upload/<path>/url" -b cookies.txt
```

### Delete an uploaded file
```bash
curl -X DELETE "http://localhost:4040/api/upload/<path>" -b cookies.txt
```

---

## Health check (public)

```bash
curl -X GET http://localhost:4040/health
```

Response: `{ "status": "ok", "timestamp": "2026-12-08T..." }`
