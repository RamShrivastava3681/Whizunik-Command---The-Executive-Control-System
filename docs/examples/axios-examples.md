# Axios Examples

Node.js or browser. Base URL: `http://localhost:4040/api`.

```js
import axios from "axios";

const BASE = "http://localhost:4040/api";

const client = axios.create({
  baseURL: BASE,
  withCredentials: true, // httpOnly session cookie
});

// Optional: add a Bearer token instead of the cookie
// client.defaults.headers.common["Authorization"] = `Bearer ${token}`;

// Response error helper
const handle = (err) => {
  if (err?.response) {
    throw new Error(`${err.response.status}: ${err.response.data?.error}`);
  }
  throw err;
};

// --- Authentication -----------------------------------------------------

await client.post("/auth/login", {
  email: "integrator@example.com",
  password: "Str0ng!Pass",
});

const { data: me } = await client.get("/auth/me");
console.log("User:", me.email, me.roles);

// Logout
await client.post("/auth/logout");

// --- Customers ----------------------------------------------------------

const { data: debtors } = await client.get("/debtors");
const { data: debtor } = await client.post("/debtors", {
  name: "Acme Trading Pvt Ltd",
  contactEmail: "ramesh@acme.com",
  gstin: "29ABCDE1234F1Z5",
  city: "Bengaluru",
  state: "Karnataka",
  paymentTermsType: "credit",
  creditLimit: 500000,
  enforceCreditLimit: true,
});

// --- Products -----------------------------------------------------------

const { data: products } = await client.get("/products");
const { data: sku } = await client.get("/products/check-sku", {
  params: { sku: "ADV-RUN-PRO-BLU-42" },
});
console.log("SKU exists:", sku.exists);

// --- Sales order --------------------------------------------------------

const { data: so } = await client.post("/goods-sales-orders", {
  customerId: debtor.id,
  customerName: debtor.name,
  lines: [{ productId: products[0].id, orderedQty: 5, unitPrice: 800 }],
});

await client.post(`/goods-sales-orders/${so.id}/warehouse-approve`, {
  action: "approve",
  stockStatus: "reserved",
});

await client.post(`/goods-sales-orders/${so.id}/checker-approve`, {
  action: "approve",
});

// Client acceptance (public token endpoint — no session needed)
const publicClient = axios.create({ baseURL: BASE });
await publicClient.post(`/approvals/${token}`, {
  decision: "approved",
  comments: "",
});

// --- Invoice ------------------------------------------------------------

const { data: invoice } = await client.post("/invoices", {
  debtorId: debtor.id,
  goodsSalesOrderId: so.id,
  lines: [{ productId: products[0].id, quantity: 5, unitPrice: 800 }],
  issueDate: "2026-12-08",
  dueDate: "2026-12-22",
});

await client.post(`/invoices/${invoice.id}/issue`);
await client.post(`/invoices/${invoice.id}/irn`, {
  irn: "<64-hex-irn>",
  ewbNumber: "<ewb-number>",
  source: "manual",
});

// --- Dispatch -----------------------------------------------------------

const { data: dispatch } = await client.post("/goods-dispatches", {
  goodsSalesOrderId: so.id,
  lines: [{ productId: products[0].id, dispatchedQty: 5 }],
});

await client.post(`/goods-dispatches/${dispatch.id}/confirm`);
await client.post(`/goods-dispatches/${dispatch.id}/shipping-status`, {
  status: "dispatched",
});

// --- Stock --------------------------------------------------------------

await client.post("/stock-movements", {
  productId: products[0].id,
  quantity: 100,
  direction: "in",
  reason: "Opening stock",
  notes: "Initial receipt",
});

const { data: check } = await client.get(
  `/goods-sales-orders/${so.id}/stock-check`
);
if (!check.sufficient) {
  console.warn("Short lines:", check.shortLines);
}

// --- Reports (snake_case keys) ------------------------------------------

const { data: aging } = await client.get("/reports/aging", {
  params: { bucket: "d1_30", page: 1, limit: 25 },
});
// rows use snake_case: invoice_number, buyer_id, d1_30, total, ...

// --- Amazon sync --------------------------------------------------------

const { data: sync } = await client.post("/amazon/sync", {
  module: "all",
});
console.log("Trace:", sync.traceId);

const { data: status } = await client.get("/amazon/sync-status");

// --- File upload --------------------------------------------------------

const form = new FormData();
form.append("file", fileInput.files[0]); // File from <input type="file">
form.append("scope", "purchase_invoices");

const { data: upload } = await client.post("/upload", form, {
  headers: { "Content-Type": "multipart/form-data" },
});
console.log("Uploaded to:", upload.path);

// Signed download URL
const { data: signed } = await client.get(`/upload/${encodeURIComponent(upload.path)}/url`);

// --- Error handling -----------------------------------------------------

try {
  await client.post("/invoices", { debtorId: "missing" });
} catch (err) {
  handle(err); // 400 { error: "Select a customer" }
}