# JavaScript Fetch Examples

Base URL: `http://localhost:4040/api`. The session cookie (`auth_token`) is
httpOnly, so the browser sends it automatically with `credentials: "include"`.

```js
const BASE = "http://localhost:4040/api";

const api = (path, opts = {}) =>
  fetch(`${BASE}${path}`, {
    ...opts,
    credentials: "include", // send/receive httpOnly cookie
    headers: {
      "Content-Type": "application/json",
      ...opts.headers,
    },
  });

// --- Authentication -----------------------------------------------------

// Login (server sets the auth_token cookie)
await api("/auth/login", {
  method: "POST",
  body: JSON.stringify({
    email: "integrator@example.com",
    password: "Str0ng!Pass",
  }),
});

// Profile
const meRes = await api("/auth/me");
const me = await meRes.json(); // { id, email, roles: [...] }

// Logout
await api("/auth/logout", { method: "POST" });

// --- Customers ----------------------------------------------------------

const [debtorsRes, productsRes] = await Promise.all([
  api("/debtors"),
  api("/products"),
]);
const debtors = await debtorsRes.json();
const products = await productsRes.json();

// Create a customer
const debtorRes = await api("/debtors", {
  method: "POST",
  body: JSON.stringify({
    name: "Acme Trading Pvt Ltd",
    contactEmail: "ramesh@acme.com",
    gstin: "29ABCDE1234F1Z5",
    city: "Bengaluru",
    state: "Karnataka",
    paymentTermsType: "credit",
    creditLimit: 500000,
    enforceCreditLimit: true,
  }),
});
const debtor = await debtorRes.json();

// --- Sales order --------------------------------------------------------

const soRes = await api("/goods-sales-orders", {
  method: "POST",
  body: JSON.stringify({
    customerId: debtor.id,
    customerName: debtor.name,
    lines: [
      { productId: products[0].id, orderedQty: 5, unitPrice: 800 },
    ],
  }),
});
const so = await soRes.json();

// Warehouse sign-off (operations role)
await api(`/goods-sales-orders/${so.id}/warehouse-approve`, {
  method: "POST",
  body: JSON.stringify({ action: "approve", stockStatus: "reserved" }),
});

// Checker confirmation
await api(`/goods-sales-orders/${so.id}/checker-approve`, {
  method: "POST",
  body: JSON.stringify({ action: "approve" }),
});

// Client acceptance via public token (no cookie needed)
await fetch(`${BASE.replace("/api", "")}/approvals/${token}`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ decision: "approved", comments: "" }),
});

// --- Invoice ------------------------------------------------------------

const invRes = await api("/invoices", {
  method: "POST",
  body: JSON.stringify({
    debtorId: debtor.id,
    goodsSalesOrderId: so.id,
    lines: [{ productId: products[0].id, quantity: 5, unitPrice: 800 }],
    issueDate: "2026-12-08",
    dueDate: "2026-12-22",
  }),
});
const invoice = await invRes.json();

// Issue + IRN
await api(`/invoices/${invoice.id}/issue`, { method: "POST" });
await api(`/invoices/${invoice.id}/irn`, {
  method: "POST",
  body: JSON.stringify({
    irn: "<64-hex-irn>",
    ewbNumber: "<ewb-number>",
    source: "manual",
  }),
});

// --- Dispatch -----------------------------------------------------------

const dispRes = await api("/goods-dispatches", {
  method: "POST",
  body: JSON.stringify({
    goodsSalesOrderId: so.id,
    lines: [{ productId: products[0].id, dispatchedQty: 5 }],
  }),
});
const dispatch = await dispRes.json();

await api(`/goods-dispatches/${dispatch.id}/confirm`, { method: "POST" });
await api(`/goods-dispatches/${dispatch.id}/shipping-status`, {
  method: "POST",
  body: JSON.stringify({ status: "dispatched" }),
});

// --- Download PDF (binary) ----------------------------------------------

const pdfRes = await api(`/invoices/${invoice.id}/pdf`);
const pdfBlob = await pdfRes.blob();
const url = URL.createObjectURL(pdfBlob);
const a = document.createElement("a");
a.href = url;
a.download = "invoice.pdf";
a.click();

// --- Error handling -----------------------------------------------------

try {
  await api("/invoices", { method: "POST", body: JSON.stringify({}) });
} catch (err) {
  // network error
}
const bad = await api("/debtors/999");
if (!bad.ok) {
  const { error } = await bad.json();
  console.error(bad.status, error); // e.g. 404 "Not found"
}