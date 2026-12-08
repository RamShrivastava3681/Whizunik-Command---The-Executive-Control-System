# API Reference — Finance & Treasury

Base paths: `/api/cash-flow/*`, `/api/advances/*`, `/api/expenses/*`,
`/api/chart-of-accounts/*`, `/api/journals/*`,
`/api/account-transactions/:accountId`, `/api/bulk-payments/*`,
`/api/bank-reconciliation/*`.

## Cash flow

All cash-flow routes require JWT. Writes require `factor_admin` or `treasury`
(`requireCashFlowWrite`); settings writes require `factor_admin`
(`requireCashFlowAdmin`).

### Settings

#### GET /cash-flow/settings
Get cash-flow settings (`minimumCashBuffer`, `baseCurrency`) for the client.

#### PUT /cash-flow/settings
Update settings. `minimumCashBuffer` must be non-negative.

**Auth:** JWT + `factor_admin`

### Cash accounts

#### GET /cash-accounts
List cash/bank accounts.

#### GET /cash-accounts/:id
Get one account.

#### POST /cash-accounts
Create an account. Fields: `accountName` (required), `accountType` (default
`BANK`), `currentBalance`, `restrictedBalance`, `status` (default `active`).

**Auth:** JWT + `factor_admin`/`treasury`

#### PUT /cash-accounts/:id
Update an account (owner only).

#### DELETE /cash-accounts/:id
Delete an account.

#### POST /cash-accounts/:id/reconcile
Reconcile: set `currentBalance` to the actual bank balance (new opening
balance for the forecast period). Requires `actualBalance` >= 0.

**Auth:** JWT + `factor_admin`/`treasury`

**Database entities:** `CashAccount`

### Expected inflows

#### GET /cash-flow/inflows
List expected inflows.

#### GET /cash-flow/inflows/:id
Get one inflow.

#### POST /cash-flow/inflows
Create an inflow. `type` must be one of:
`CUSTOMER_COLLECTION`, `CUSTOMER_ADVANCE_RECEIVED`,
`MARKETPLACE_SETTLEMENT`, `CASH_SALE_POS`, `WEBSITE_PAYMENT_GATEWAY`,
`SALES_RETURN_RECOVERY`, `SUPPLIER_REFUND`, `BANK_INTEREST_RECEIVED`,
`LOAN_DISBURSEMENT`, `CAPITAL_INTRODUCED`, `TAX_REFUND`, `INSURANCE_CLAIM`,
`ADVANCE_RECEIPT`, `DEPOSIT_REFUND`, `INTEREST_RECEIPT`, `LOAN_WORKING_CAPITAL`,
`OTHER`. `amount` > 0, `expectedDate` required.

#### PUT /cash-flow/inflows/:id
Update an inflow.

#### DELETE /cash-flow/inflows/:id
Delete an inflow.

**Database entities:** `ExpectedInflow`

### Expected outflows

#### GET /cash-flow/outflows
List expected outflows.

#### POST /cash-flow/outflows
Create an outflow. `type` must be one of:
`SUPPLIER_PAYMENT`, `PLANNED_PURCHASE_COMMITMENT`, `SUPPLIER_ADVANCE_PAID`,
`FREIGHT_LOGISTICS`, `MARKETPLACE_FEES`, `MARKETPLACE_ADVERTISING`,
`SALARY`, `RENT`, `UTILITY`, `MARKETING`, `TRAVEL_REIMBURSEMENT`, `TAX`,
`EMI`, `INSURANCE`, `CUSTOMER_REFUND`, `SUPPLIER_RETURN_COST`,
`CAPITAL_WITHDRAWAL`, `CAPEX`, `BANK_CHARGES`, `SOFTWARE`, `WAREHOUSE`,
`PROFESSIONAL_FEE`, `OTHER`.

**Database entities:** `ExpectedOutflow`

### Purchase commitments

#### GET /cash-flow/commitments
List purchase commitments.

#### POST /cash-flow/commitments
Create: `expectedPaymentAmount` (> 0), `expectedPaymentDate`,
`linkedPO`, `supplierId`, `supplierName`, `advancePaymentRequired`,
`criticalStockDependency`, `notes`.

### Recurring expenses

#### GET /cash-flow/recurring
List recurring expenses.

#### POST /cash-flow/recurring
Create: `category`, `description`, `amount` (> 0), `frequency`
(`WEEKLY`/`MONTHLY`/`QUARTERLY`/`ANNUAL`), `paymentDay`, `startDate`,
`endDate`, `status`.

### Marketplace settlements

#### GET /cash-flow/settlements
List marketplace settlements.

#### POST /cash-flow/settlements
Create: `marketplaceName`, `grossSales` (>= 0), `marketplaceFees`,
`deductions`, `refundsReturns`, `expectedSettlementDate`, `settlementReference`,
`settlementPeriod`, `notes`.

**Database entities:** `MarketplaceSettlement`

### Forecast endpoints

#### GET /cash-flow/forecast[?mode=daily|weekly|monthly&view=base|with_commitments]
Compute the cash-flow forecast via `CashFlowEngine.computeForecast`.

#### GET /cash-flow/forecast/daily, /weekly, /monthly
Convenience endpoints with fixed mode.

### Uninvoiced POs

#### GET /cash-flow/uninvoiced-pos
POs that are not cancelled/draft/pending_review and have no linked live
purchase invoice (approved purchase commitments).

#### GET /cash-flow/planned-pos
POs in `draft` or `pending_review`.

### Traceability

#### GET /cash-flow/trace/:sourceType/:sourceId
Resolve traceability for a forecast line item. `sourceType`:
`invoice`, `purchase_invoice`, `inflow`, `outflow`, `commitment`,
`marketplace`, `recurring`.

### GST collection

#### GET /cash-flow/gst-collection
Per-invoice GST ledger (output vs input GST). Portfolio-wide if no client
scope.

### Marketplace demo

#### GET /cash-flow/marketplace-demo/orders | /invoices
List demo marketplace orders/invoices.

#### POST /cash-flow/marketplace-demo/orders
Create a demo order (`marketplace`, `externalOrderId`, `channelSku`,
`whizunikSku`, `quantity`, `unitPrice`, `ecommerceWarehouse`).

#### POST /cash-flow/marketplace-demo/orders/:id/payment
Record payment and create a demo invoice.

### Summary

#### GET /cash-flow/summary
Cash-flow summary metrics.

**Database entities:** `CashAccount`, `ExpectedInflow`, `ExpectedOutflow`,
`PurchaseCommitment`, `RecurringExpense`, `MarketplaceSettlement`,
`MarketplaceDemo`, `GoodsPO`, `PurchaseInvoice`, `Invoice`, `Debtor`, `Vendor`

---

## Advances

Customer/supplier advances linked to proformas/invoices.

| Method | Path |
|---|---|
| GET | `/advances` |
| POST | `/advances` |
| PUT | `/advances/:id` |
| DELETE | `/advances/:id` |

**Auth:** JWT for all. List supports `?scope=all`.

GET response enriches each advance with the linked proforma/invoice and
counterparty name (debtor/vendor).

**Database entities:** `Advance`, `PurchaseOrder`, `Invoice`,
`PurchaseInvoice`, `Debtor`, `Vendor`

---

## Expenses

| Method | Path |
|---|---|
| GET | `/expenses` |
| POST | `/expenses` |
| PUT | `/expenses/:id` |
| DELETE | `/expenses/:id` |

**Auth:** JWT. List supports `?scope=all`.

**Database entities:** `Expense`

---

## Chart of Accounts

| Method | Path | Auth |
|---|---|---|
| GET | `/chart-of-accounts` | JWT |
| POST | `/chart-of-accounts` | JWT |
| PUT | `/chart-of-accounts/:id` | JWT |
| DELETE | `/chart-of-accounts/:id` | JWT (system accounts protected) |
| POST | `/chart-of-accounts/seed` | JWT |

Seed creates default accounts for the client.

**Database entities:** `ChartOfAccount`

---

## Journals

| Method | Path |
|---|---|
| GET | `/journals` |
| GET | `/journals/:id` (with lines) |
| POST | `/journals` (header + lines) |
| DELETE | `/journals/:id` |

**Auth:** JWT. Delete respects `source` protection.

**GET /account-transactions/:accountId**
Get all journal lines and journals for an account.

**Database entities:** `Journal`, `JournalLine`, `ChartOfAccount`

---

## Bank reconciliation

### POST /bank-reconciliation/reconcile
Read-only: match bank statement entries against open invoices by UTR, invoice
number in narration, or party name + exact outstanding amount. Nothing is
written. Max 2000 entries per run.

**Auth:** JWT + `factor_admin`/`treasury`

**Body:** `{ entries: [...] }`

### POST /bank-reconciliation/apply
Record confirmed statement lines as payments. Sales invoices via
`Invoice.recordPayment` (audit, domain event, cash-flow sync, paid email);
purchase invoices accumulate `amountPaid`. A UTR already recorded is refused.
Max 500 matches per apply.

**Auth:** JWT + `factor_admin`/`treasury`

**Body:** `{ matches: [...] }`

**Database entities:** `Invoice`, `PurchaseInvoice`, `BulkPayment`

---

## Bulk payments

FIFO / two-pass FIFO / manual allocation of cash across open invoices (AR +
AP). Treasury/admin only.

### POST /bulk-payments/process
Allocate cash to a debtor's open sales invoices.

**Body:**
| Field | Type | Required |
|---|---|---|
| debtorId | string | Yes |
| paymentDate | string | Yes |
| amount | number | Yes (> 0) |
| useBalance | boolean | No (default false) |
| mode | string | Yes | `manual`, `fifo`, `two_pass_fifo` |
| selectedInvoiceIds | string[] | No |
| settleCreditNoteIds | string[] | No |

**Response (201):**
```json
{
  "paymentId": "...",
  "amount": 100000,
  "remaining": 0,
  "closed": [{ "id": "...", "invoiceNumber": "...", "amount": 50000 }],
  "partiallyPaid": [],
  "skipped": [],
  "settledCredits": [],
  "creditErrors": []
}
```

**Modes:**
- `manual`: pay selected invoices in order
- `fifo`: strict FIFO, oldest due first, never partial-pay
- `two_pass_fifo`: pass 1 = due on/before payment date; pass 2 = rest, future
  invoices pre-close on their due date (late days = 0)

### POST /bulk-payments/process-purchase
Same allocation for a vendor's purchase invoices.

### GET /bulk-payments/balance/:debtorId
Get remaining (unallocated) balance for a debtor.

### GET /bulk-payments/purchase-balance/:vendorId
Get remaining balance for a vendor (key `vendor_<id>`).

### GET /bulk-payments/history
Payment history with enriched party names.

### POST /bulk-payments/reverse/:paymentId
Reverse a bulk payment: reopen invoices, restore credit notes. Treasury/admin.

**Database entities:** `BulkPayment`, `Invoice`, `PurchaseInvoice`,
`CreditDebitNote`

---

## Reminders

### GET /reminder-logs
List reminder logs (newest first).

### POST /invoices/:id/send-reminder
Manually send a reminder for a sales invoice (admin + audit).

### POST /purchase-invoices/:id/send-reminder
Manually send a reminder for a purchase invoice (admin + audit).

### POST /reminders/run
Trigger the full reminder scheduler (admin + audit).

### GET /reminder-settings
Read automatic-reminder config (`enabled`, `scheduleDays`, `sendToCustomer`).

### PUT /reminder-settings
Update automatic reminders (admin + audit).

**Database entities:** `ReminderLog`, `ReminderSettings`
