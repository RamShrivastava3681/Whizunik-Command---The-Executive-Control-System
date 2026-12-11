/**
 * Unified document detail service (Phase 2 of the simplification brief).
 *
 * Every core operational record (sales order, purchase order, sales invoice,
 * purchase invoice, dispatch, credit/debit note) is normalised into ONE
 * envelope so the frontend can render the exact same document shell for all of
 * them: header, dynamic workflow progress, main panel, side panel.
 *
 * The service performs bounded point-reads only (GetItem by id) plus bounded
 * document-scoped queries. No entity-wide reads, no scans. Anything that cannot
 * be computed is returned as `null` so the UI can render "Not available".
 */
import * as GoodsSO from "../models/goods-sales-order.js";
import * as GoodsPO from "../models/goods-purchase-order.js";
import * as Invoice from "../models/invoice.js";
import * as PurchaseInvoice from "../models/purchase-invoice.js";
import * as GoodsDispatch from "../models/goods-dispatch.js";
import * as CDNote from "../models/credit-debit-note.js";
import * as DocTimeline from "../models/doc-timeline.js";
import * as AuditLog from "../models/audit-log.js";

export type DocumentType =
  | "sales_order"
  | "purchase_order"
  | "sales_invoice"
  | "purchase_invoice"
  | "dispatch"
  | "credit_note";

export const DOCUMENT_TYPES: DocumentType[] = [
  "sales_order",
  "purchase_order",
  "sales_invoice",
  "purchase_invoice",
  "dispatch",
  "credit_note",
];

const DOC_LABELS: Record<DocumentType, string> = {
  sales_order: "Sales Order",
  purchase_order: "Purchase Order",
  sales_invoice: "Tax Invoice",
  purchase_invoice: "Purchase Invoice",
  dispatch: "Dispatch",
  credit_note: "Credit / Debit Note",
};

/** Workflow spine from the brief. Each document type declares the subset that
 *  actually applies to it (dynamic relevance rule — never show inapplicable
 *  steps). */
const WORKFLOW: Record<DocumentType, string[]> = {
  sales_order: ["created", "reviewed", "approved", "fulfilled", "invoiced", "paid"],
  purchase_order: ["created", "reviewed", "approved", "fulfilled", "invoiced", "paid"],
  sales_invoice: ["created", "approved", "invoiced", "paid"],
  purchase_invoice: ["created", "reviewed", "approved", "invoiced", "paid"],
  dispatch: ["created", "approved", "fulfilled"],
  credit_note: ["created", "reviewed", "approved", "paid"],
};

const STEP_LABELS: Record<string, string> = {
  created: "Created",
  reviewed: "Reviewed",
  approved: "Approved",
  fulfilled: "Fulfilled",
  invoiced: "Invoiced",
  paid: "Paid",
};

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  pending: "Pending",
  pending_review: "Awaiting review",
  pending_approval: "Awaiting approval",
  confirmed: "Confirmed",
  approved: "Approved",
  approved_for_payment: "Approved for payment",
  verified: "Verified",
  partially_paid: "Partially paid",
  paid: "Paid",
  cancelled: "Cancelled",
  rejected: "Rejected",
  on_hold: "On hold",
  partially_dispatched: "Partially dispatched",
  fully_dispatched: "Fully dispatched",
  awaiting_pickup: "Awaiting pickup",
  picked: "Picked",
  packed: "Packed",
  dispatched: "Dispatched",
  delivered: "Delivered",
  returned: "Returned",
  received: "Received",
  open: "Open",
};

export type StepState = "done" | "current" | "pending";

export interface DocumentAction {
  label: string;
  /** Existing workbench route that opens the correct next action. */
  deepLink: string;
  reason: string;
}

export interface DocumentLine {
  description: string;
  sku: string | null;
  hsn: string | null;
  quantity: number | null;
  unit: string | null;
  unitPrice: number | null;
  gstRate: number | null;
  lineTotal: number | null;
}

export interface DocumentEnvelope {
  docType: DocumentType;
  docId: string;
  asOf: string;
  header: {
    typeLabel: string;
    number: string | null;
    partyLabel: string;
    partyName: string | null;
    status: string | null;
    statusLabel: string;
    owner: string | null;
    documentDate: string | null;
    dueDate: string | null;
    primaryAction: DocumentAction | null;
  };
  progress: {
    steps: Array<{ id: string; label: string; state: StepState }>;
    currentStep: string | null;
  };
  main: {
    lines: DocumentLine[];
    lineCount: number;
    linesTruncated: boolean;
    totals: Array<{ label: string; value: number | null; emphasis?: boolean }>;
    addresses: Array<{ label: string; value: string | null }>;
    attachments: Array<{ name: string; url: string }>;
    meta: Array<{ label: string; value: string | null }>;
  };
  /** Compliance / integration payloads and internal identifiers. Hidden for
   *  roles that must not see system detail (progressive disclosure). */
  technical: {
    visible: boolean;
    sections: Array<{ id: string; label: string; rows: Array<{ label: string; value: string }> }>;
  };
  side: {
    nextAction: DocumentAction | null;
    timeline: Array<{
      id: string;
      kind: string;
      actor: string;
      text: string | null;
      createdAt: string;
    }>;
    comments: Array<{ id: string; actor: string; text: string; createdAt: string }>;
    related: Array<{ type: string; id: string; number: string | null; deepLink: string | null }>;
    audit: Array<{ id: string; action: string; actor: string; createdAt: string }>;
  };
}

const MAX_LINES = 200;
const MAX_TIMELINE = 50;
const MAX_AUDIT = 20;

function humanizeStatus(status: string | null | undefined): string {
  if (!status) return "Not available";
  const key = String(status).toLowerCase();
  if (STATUS_LABELS[key]) return STATUS_LABELS[key];
  return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function numOrNull(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function strOrNull(value: unknown): string | null {
  if (value == null) return null;
  const s = String(value).trim();
  return s.length > 0 ? s : null;
}

function buildProgress(
  docType: DocumentType,
  reached: Record<string, boolean>,
  currentStep: string | null,
): DocumentEnvelope["progress"] {
  const spine = WORKFLOW[docType];
  const steps = spine.map((id) => {
    let state: StepState = "pending";
    if (reached[id]) state = "done";
    if (id === currentStep) state = "current";
    return { id, label: STEP_LABELS[id] ?? id, state };
  });
  return { steps, currentStep };
}

function attachmentsFrom(documents: unknown): Array<{ name: string; url: string }> {
  if (!Array.isArray(documents)) return [];
  return documents
    .filter((d: any) => d && (d.url || d.path))
    .slice(0, 20)
    .map((d: any) => ({
      name: strOrNull(d.name) ?? strOrNull(d.fileName) ?? "Attachment",
      url: String(d.url ?? d.path ?? ""),
    }));
}

/** Only business/finance roles may inspect raw payloads and internal ids. */
function technicalVisibleFor(roles: string[]): boolean {
  if (roles.length === 0) return false;
  if (roles.includes("sales_rep")) return false;
  return roles.some((r) =>
    ["factor_admin", "super_admin", "treasury", "checker", "operations"].includes(r),
  );
}

type Normalized = Omit<DocumentEnvelope, "docType" | "docId" | "asOf" | "technical" | "side"> & {
  /** Values used to build the technical drawer. */
  technicalSections: Array<{
    id: string;
    label: string;
    rows: Array<{ label: string; value: string }>;
  }>;
  related: Array<{ type: string; id: string; number: string | null; deepLink: string | null }>;
};

function salesOrderEnvelope(so: GoodsSO.GoodsSalesOrder): Normalized {
  const status = so.status ?? null;
  const dispatched = status === "fully_dispatched";
  const invoiceLinked = !!(so as any).linkedInvoiceId;
  // Sales orders never carry a "paid" status themselves — payment is tracked on
  // the linked invoice. The step stays pending until that invoice is settled.
  const paid = false;

  const reached = {
    created: true,
    reviewed: !!(so as any).salesReviewedAt || !!(so as any).reviewedAt,
    approved: ["confirmed", "partially_dispatched", "fully_dispatched"].includes(String(status)),
    fulfilled: dispatched,
    invoiced: invoiceLinked || paid,
    paid,
  };
  const currentStep = paid
    ? "paid"
    : invoiceLinked
      ? "invoiced"
      : dispatched
        ? "fulfilled"
        : reached.approved
          ? "fulfilled"
          : reached.reviewed
            ? "approved"
            : "reviewed";

  const lines = Array.isArray(so.lines) ? so.lines : [];
  const mappedLines: DocumentLine[] = lines.slice(0, MAX_LINES).map((l: any) => ({
    description: strOrNull(l.name ?? l.description ?? l.sku) ?? "Line item",
    sku: strOrNull(l.sku),
    hsn: strOrNull(l.hsnCode ?? l.hsn),
    quantity: numOrNull(l.quantity ?? l.orderedQty),
    unit: strOrNull(l.unit),
    unitPrice: numOrNull(l.unitPrice),
    gstRate: numOrNull(l.gstRate),
    lineTotal: numOrNull(l.lineTotal),
  }));

  const subtotal = numOrNull((so as any).subtotal);
  const taxTotal = numOrNull((so as any).gstTotal ?? (so as any).taxAmount);
  const grandTotal = numOrNull((so as any).grandTotal ?? (so as any).amount);

  return {
    header: {
      typeLabel: DOC_LABELS.sales_order,
      number: strOrNull(so.soNumber),
      partyLabel: "Customer",
      partyName: strOrNull(so.customerName),
      status,
      statusLabel: humanizeStatus(status),
      owner: strOrNull(so.salespersonName),
      documentDate: strOrNull(so.orderDate),
      dueDate: strOrNull(so.expectedDeliveryDate ?? so.expectedDispatchDate),
      primaryAction: !so.warehouseStatus || so.warehouseStatus === "pending"
        ? {
            label: "Review order",
            deepLink: `/app/sales-orders?soId=${encodeURIComponent(so.id)}`,
            reason: "The warehouse cannot release this order until it is reviewed and approved.",
          }
        : !dispatched
          ? {
              label: "Create dispatch",
              deepLink: `/app/dispatches?createFromSo=${encodeURIComponent(so.id)}`,
              reason: "The order is approved — the next step is recording the outbound dispatch.",
            }
          : !invoiceLinked
            ? {
                label: "Create invoice",
                deepLink: `/app/invoices?createFromSo=${encodeURIComponent(so.id)}`,
                reason: "Goods are dispatched — raise the tax invoice to bill the customer.",
              }
            : null,
    },
    progress: buildProgress("sales_order", reached, currentStep),
    main: {
      lines: mappedLines,
      lineCount: lines.length,
      linesTruncated: lines.length > MAX_LINES,
      totals: [
        { label: "Subtotal", value: subtotal },
        { label: "Tax", value: taxTotal },
        { label: "Grand total", value: grandTotal, emphasis: true },
      ],
      addresses: [
        { label: "Billing address", value: strOrNull(so.billingAddress) },
        { label: "Shipping address", value: strOrNull(so.deliveryAddress) },
      ],
      attachments: attachmentsFrom(so.documents),
      meta: [
        { label: "Order date", value: strOrNull(so.orderDate) },
        { label: "Expected dispatch", value: strOrNull(so.expectedDispatchDate) },
        { label: "Expected delivery", value: strOrNull(so.expectedDeliveryDate) },
        { label: "Payment terms", value: strOrNull(so.paymentTermName ?? so.paymentTerms) },
      ],
    },
    technicalSections: [
      {
        id: "identifiers",
        label: "Internal identifiers",
        rows: [
          { label: "Sales order ID", value: so.id },
          { label: "Customer ID", value: strOrNull(so.customerId) ?? "Not available" },
          { label: "Billing GSTIN", value: strOrNull(so.billGstin) ?? "Not available" },
          { label: "Shipping GSTIN", value: strOrNull(so.shipGstin) ?? "Not available" },
        ],
      },
    ],
    related: [],
  };
}

function purchaseOrderEnvelope(po: GoodsPO.GoodsPurchaseOrder): Normalized {
  const status = po.status ?? null;
  const receivedFully = ["received", "closed", "completed"].includes(String(status));
  const receivedAny = Number((po as any).receivedQty ?? 0) > 0 || receivedFully;

  const reached = {
    created: true,
    reviewed: true,
    approved: String(status) !== "draft",
    fulfilled: receivedFully,
    invoiced: !!(po as any).linkedPurchaseInvoiceId || receivedFully,
    paid: String(status) === "closed" || !!(po as any).paidAt,
  };
  const currentStep = reached.paid
    ? "paid"
    : reached.fulfilled
      ? "invoiced"
      : reached.approved
        ? "fulfilled"
        : "approved";

  const lines = Array.isArray(po.lines) ? po.lines : [];
  const mappedLines: DocumentLine[] = lines.slice(0, MAX_LINES).map((l: any) => ({
    description: strOrNull(l.name ?? l.description) ?? "Line item",
    sku: strOrNull(l.sku),
    hsn: strOrNull(l.hsnCode ?? l.hsn),
    quantity: numOrNull(l.orderedQty ?? l.quantity),
    unit: strOrNull(l.unit),
    unitPrice: numOrNull(l.unitPrice),
    gstRate: numOrNull(l.gstRate),
    lineTotal: numOrNull(l.lineTotal),
  }));

  return {
    header: {
      typeLabel: DOC_LABELS.purchase_order,
      number: strOrNull(po.poNumber),
      partyLabel: "Supplier",
      partyName: strOrNull(po.supplierName),
      status,
      statusLabel: humanizeStatus(status),
      owner: strOrNull(po.buyerName),
      documentDate: strOrNull(po.poDate),
      dueDate: strOrNull(po.expectedDeliveryDate),
      primaryAction: !receivedAny
        ? {
            label: "Record goods receipt",
            deepLink: `/app/grn?createFromPo=${encodeURIComponent(po.id)}`,
            reason: "Nothing has been received against this purchase order yet.",
          }
        : {
            label: "Record supplier invoice",
            deepLink: `/app/purchases?createFromPo=${encodeURIComponent(po.id)}`,
            reason: "Goods are received — capture the supplier invoice to book the payable.",
          },
    },
    progress: buildProgress("purchase_order", reached, currentStep),
    main: {
      lines: mappedLines,
      lineCount: lines.length,
      linesTruncated: lines.length > MAX_LINES,
      totals: [
        { label: "Subtotal", value: numOrNull((po as any).subtotal) },
        { label: "Tax", value: numOrNull((po as any).gstTotal) },
        { label: "Grand total", value: numOrNull((po as any).grandTotal), emphasis: true },
      ],
      addresses: [
        { label: "Vendor address", value: strOrNull(po.vendorAddress) },
        { label: "Delivery warehouse", value: strOrNull(po.warehouse) },
      ],
      attachments: attachmentsFrom((po as any).documents),
      meta: [
        { label: "PO date", value: strOrNull(po.poDate) },
        { label: "Expected delivery", value: strOrNull(po.expectedDeliveryDate) },
        { label: "Payment terms", value: strOrNull(po.paymentTermsNote ?? po.paymentTerms) },
        { label: "Place of supply", value: strOrNull(po.placeOfSupply) },
      ],
    },
    technicalSections: [
      {
        id: "identifiers",
        label: "Internal identifiers",
        rows: [
          { label: "Purchase order ID", value: po.id },
          { label: "Supplier ID", value: strOrNull(po.supplierId) ?? "Not available" },
          { label: "Vendor GSTIN", value: strOrNull(po.vendorGstin) ?? "Not available" },
        ],
      },
    ],
    related: [],
  };
}

function salesInvoiceEnvelope(inv: Invoice.Invoice): Normalized {
  const status = inv.status ?? null;
  const paid = ["paid", "closed"].includes(String(status));
  const approved = !!(inv as any).approvedAt || String(status) !== "draft";

  const reached = { created: true, approved, invoiced: true, paid };
  const currentStep = paid ? "paid" : !inv.irn ? "approved" : "paid";

  const lines = Array.isArray(inv.lineItems) ? inv.lineItems : [];
  const mappedLines: DocumentLine[] = lines.slice(0, MAX_LINES).map((l: any) => ({
    description: strOrNull(l.description ?? l.name ?? l.item) ?? "Line item",
    sku: strOrNull(l.sku),
    hsn: strOrNull(l.hsnCode ?? l.hsn),
    quantity: numOrNull(l.quantity),
    unit: strOrNull(l.unit),
    unitPrice: numOrNull(l.unitPrice ?? l.rate),
    gstRate: numOrNull(l.gstRate ?? l.taxRate),
    lineTotal: numOrNull(l.lineTotal ?? l.amount),
  }));

  return {
    header: {
      typeLabel: DOC_LABELS.sales_invoice,
      number: strOrNull(inv.invoiceNumber),
      partyLabel: "Customer",
      partyName: strOrNull((inv as any).debtorName ?? inv.consigneeName),
      status,
      statusLabel: humanizeStatus(status),
      owner: strOrNull(inv.irnEnteredBy),
      documentDate: strOrNull(inv.issueDate),
      dueDate: strOrNull(inv.dueDate),
      primaryAction: !inv.irn
        ? {
            label: "Upload IRN",
            deepLink: `/app/invoices?irnFor=${encodeURIComponent(inv.id)}`,
            reason: "A tax invoice above the e-invoice threshold cannot be legally issued without an IRN.",
          }
        : !paid
          ? {
              label: "Record payment",
              deepLink: `/app/invoices?utrFor=${encodeURIComponent(inv.id)}`,
              reason: "The invoice is compliant and awaiting the customer payment reference.",
            }
          : null,
    },
    progress: buildProgress("sales_invoice", reached, currentStep),
    main: {
      lines: mappedLines,
      lineCount: lines.length,
      linesTruncated: lines.length > MAX_LINES,
      totals: [
        { label: "Subtotal", value: numOrNull(inv.subtotal) },
        { label: "Tax", value: numOrNull(inv.taxAmount) },
        { label: "Grand total", value: numOrNull(inv.amount ?? inv.totalInvoiceValue), emphasis: true },
      ],
      addresses: [
        { label: "Billing address", value: strOrNull((inv as any).buyerAddress ?? inv.consigneeAddress) },
        { label: "Shipping address", value: strOrNull(inv.consigneeAddress) },
      ],
      attachments: attachmentsFrom(inv.documents),
      meta: [
        { label: "Invoice date", value: strOrNull(inv.issueDate) },
        { label: "Due date", value: strOrNull(inv.dueDate) },
        { label: "Place of supply", value: strOrNull(inv.placeOfSupply) },
        { label: "Transporter", value: strOrNull(inv.transporter) },
      ],
    },
    technicalSections: [
      {
        id: "irn",
        label: "IRN payload",
        rows: [
          { label: "IRN", value: strOrNull(inv.irn) ?? "Not available" },
          { label: "Acknowledgement no", value: strOrNull(inv.ackNo) ?? "Not available" },
          { label: "Acknowledgement date", value: strOrNull(inv.ackDate) ?? "Not available" },
          { label: "IRN source", value: strOrNull(inv.irnSource) ?? "Not available" },
        ],
      },
      {
        id: "eway",
        label: "E-Way bill payload",
        rows: [
          { label: "E-Way bill no", value: strOrNull(inv.ewbNumber ?? inv.ewayBillNumber) ?? "Not available" },
          { label: "E-Way bill date", value: strOrNull(inv.ewbDate) ?? "Not available" },
          { label: "Valid until", value: strOrNull(inv.ewbValidUntil) ?? "Not available" },
          { label: "Vehicle number", value: strOrNull(inv.vehicleNumber) ?? "Not available" },
        ],
      },
      {
        id: "tally",
        label: "Tally metadata",
        rows: [
          { label: "Tally voucher ref", value: strOrNull(inv.tallyVoucherRef) ?? "Not available" },
          { label: "Tally invoice number", value: strOrNull(inv.tallyInvoiceNumber) ?? "Not available" },
          { label: "Invoice ID", value: inv.id },
        ],
      },
    ],
    related: [],
  };
}

function purchaseInvoiceEnvelope(inv: PurchaseInvoice.PurchaseInvoice): Normalized {
  const status = inv.status ?? null;
  const paid = String(status) === "paid";
  const reached = {
    created: true,
    reviewed: ["verified", "approved_for_payment", "partially_paid", "paid"].includes(String(status)),
    approved: ["approved_for_payment", "partially_paid", "paid"].includes(String(status)),
    invoiced: true,
    paid,
  };
  const currentStep = paid
    ? "paid"
    : reached.approved
      ? "paid"
      : reached.reviewed
        ? "approved"
        : "reviewed";

  const lines = Array.isArray(inv.lines) ? inv.lines : [];
  const mappedLines: DocumentLine[] = lines.slice(0, MAX_LINES).map((l: any) => ({
    description: strOrNull(l.name ?? l.description) ?? "Line item",
    sku: strOrNull(l.sku),
    hsn: strOrNull(l.hsnCode ?? l.hsn),
    quantity: numOrNull(l.invoiceQty ?? l.quantity),
    unit: strOrNull(l.unit),
    unitPrice: numOrNull(l.poUnitPrice ?? l.unitPrice),
    gstRate: numOrNull(l.gstRate),
    lineTotal: numOrNull(l.lineTotal),
  }));

  return {
    header: {
      typeLabel: DOC_LABELS.purchase_invoice,
      number: strOrNull(inv.invoiceNumber),
      partyLabel: "Supplier",
      partyName: strOrNull(inv.supplierName ?? inv.billToName),
      status,
      statusLabel: humanizeStatus(status),
      owner: null,
      documentDate: strOrNull(inv.issueDate),
      dueDate: strOrNull(inv.dueDate),
      primaryAction: !reached.approved
        ? {
            label: "Approve for payment",
            deepLink: `/app/purchases?openInvoice=${encodeURIComponent(inv.id)}`,
            reason: "Finance must approve this bill before treasury can release the payment.",
          }
        : !paid
          ? {
              label: "Record payment",
              deepLink: `/app/purchases?openInvoice=${encodeURIComponent(inv.id)}`,
              reason: "The bill is approved — record the supplier payment reference to close it.",
            }
          : null,
    },
    progress: buildProgress("purchase_invoice", reached, currentStep),
    main: {
      lines: mappedLines,
      lineCount: lines.length,
      linesTruncated: lines.length > MAX_LINES,
      totals: [
        { label: "Subtotal", value: numOrNull(inv.subtotal) },
        { label: "Tax", value: numOrNull(inv.gstTotal) },
        { label: "Grand total", value: numOrNull(inv.grandTotal), emphasis: true },
        { label: "Balance due", value: numOrNull(inv.balanceDue) },
      ],
      addresses: [{ label: "Billing address", value: strOrNull(inv.billToAddress) }],
      attachments: attachmentsFrom(inv.documents),
      meta: [
        { label: "Invoice date", value: strOrNull(inv.issueDate) },
        { label: "Due date", value: strOrNull(inv.dueDate) },
        { label: "Linked PO", value: strOrNull(inv.goodsPoNumber ?? inv.poNumber) },
        { label: "Linked GRN", value: strOrNull(inv.linkedGoodsReceiptNumber) },
      ],
    },
    technicalSections: [
      {
        id: "tally",
        label: "Tally metadata",
        rows: [
          { label: "Tally voucher ref", value: strOrNull(inv.tallyVoucherRef) ?? "Not available" },
          { label: "Tally invoice number", value: strOrNull(inv.tallyInvoiceNumber) ?? "Not available" },
          { label: "Purchase invoice ID", value: inv.id },
        ],
      },
      {
        id: "eway",
        label: "E-Way bill payload",
        rows: [
          { label: "E-Way bill no", value: strOrNull(inv.ewayBillNo) ?? "Not available" },
          { label: "E-Way bill date", value: strOrNull(inv.ewayBillDate) ?? "Not available" },
        ],
      },
    ],
    related: [],
  };
}

function dispatchEnvelope(d: GoodsDispatch.GoodsDispatch): Normalized {
  const status = d.status ?? null;
  const done = String(status) === "delivered" || String(status) === "returned";
  const confirmed = String(status) !== "draft" && String(status) !== "cancelled";
  const reached = { created: true, approved: confirmed, fulfilled: done };
  const currentStep = done ? "fulfilled" : confirmed ? "fulfilled" : "approved";

  const lines = Array.isArray((d as any).lines) ? (d as any).lines : [];
  const mappedLines: DocumentLine[] = lines.slice(0, MAX_LINES).map((l: any) => ({
    description: strOrNull(l.name ?? l.description ?? l.sku) ?? "Line item",
    sku: strOrNull(l.sku),
    hsn: strOrNull(l.hsnCode),
    quantity: numOrNull(l.quantity ?? l.dispatchedQty),
    unit: strOrNull(l.unit),
    unitPrice: numOrNull(l.unitPrice),
    gstRate: numOrNull(l.gstRate),
    lineTotal: numOrNull(l.lineTotal ?? l.lineValue),
  }));

  return {
    header: {
      typeLabel: DOC_LABELS.dispatch,
      number: strOrNull(d.dispatchNumber),
      partyLabel: "Customer",
      partyName: strOrNull(d.customerName),
      status,
      statusLabel: humanizeStatus(status),
      owner: strOrNull(d.dispatchedBy),
      documentDate: strOrNull(d.dispatchDate),
      dueDate: strOrNull(d.deliveryDate),
      primaryAction: !confirmed
        ? {
            label: "Confirm dispatch",
            deepLink: `/app/dispatches?dispatchId=${encodeURIComponent(d.id)}`,
            reason: "Stock is only deducted once the dispatch is confirmed — then the invoice can be raised.",
          }
        : !done
          ? {
              label: "Mark delivered",
              deepLink: `/app/dispatches?dispatchId=${encodeURIComponent(d.id)}`,
              reason: "Confirm delivery to close the fulfilment step for this order.",
            }
          : null,
    },
    progress: buildProgress("dispatch", reached, currentStep),
    main: {
      lines: mappedLines,
      lineCount: lines.length,
      linesTruncated: lines.length > MAX_LINES,
      totals: [
        { label: "Invoiced value", value: numOrNull(d.invoicedValue) },
        { label: "Invoiced GST", value: numOrNull(d.invoicedGst) },
      ],
      addresses: [{ label: "Delivery address", value: strOrNull(d.deliveryAddress) }],
      attachments: attachmentsFrom(d.documents),
      meta: [
        { label: "Dispatch date", value: strOrNull(d.dispatchDate) },
        { label: "Warehouse", value: strOrNull(d.warehouse) },
        { label: "Transporter", value: strOrNull(d.transporterName) },
        { label: "Tracking number", value: strOrNull(d.trackingNumber) },
      ],
    },
    technicalSections: [
      {
        id: "eway",
        label: "E-Way bill payload",
        rows: [
          { label: "E-Way bill no", value: strOrNull(d.ewayBillNumber) ?? "Not available" },
          { label: "Status", value: strOrNull(d.ewayBillStatus) ?? "Not available" },
          { label: "Valid until", value: strOrNull(d.ewayBillValidUntil) ?? "Not available" },
        ],
      },
      {
        id: "identifiers",
        label: "Internal identifiers",
        rows: [
          { label: "Dispatch ID", value: d.id },
          { label: "Sales order ID", value: d.goodsSalesOrderId },
          { label: "Stock debited", value: d.stockDebited ? "Yes" : "No" },
        ],
      },
    ],
    related: [],
  };
}

function creditNoteEnvelope(note: CDNote.CreditDebitNote): Normalized {
  const status = note.status ?? null;
  const approved = ["approved", "applied", "paid"].includes(String(status));
  const reached = { created: true, reviewed: String(status) !== "pending", approved, paid: approved };
  const currentStep = approved ? "paid" : reached.reviewed ? "approved" : "reviewed";

  const lines = Array.isArray(note.lineItems) ? note.lineItems : [];
  const mappedLines: DocumentLine[] = lines.slice(0, MAX_LINES).map((l: any) => ({
    description: strOrNull(l.description ?? l.name) ?? "Line item",
    sku: strOrNull(l.sku),
    hsn: strOrNull(l.hsnCode ?? l.hsn),
    quantity: numOrNull(l.quantity),
    unit: strOrNull(l.unit),
    unitPrice: numOrNull(l.unitPrice),
    gstRate: numOrNull(l.gstRate),
    lineTotal: numOrNull(l.lineTotal),
  }));

  return {
    header: {
      typeLabel: note.kind === "debit" ? "Debit Note" : "Credit Note",
      number: strOrNull(note.noteNumber),
      partyLabel: "Counterparty",
      partyName: strOrNull(note.counterparty),
      status,
      statusLabel: humanizeStatus(status),
      owner: strOrNull(note.approvedByName),
      documentDate: strOrNull(note.noteDate),
      dueDate: null,
      primaryAction: !approved
        ? {
            label: "Review note",
            deepLink: `/app/notes?noteId=${encodeURIComponent(note.id)}`,
            reason: "This note changes the outstanding balance and needs approval first.",
          }
        : null,
    },
    progress: buildProgress("credit_note", reached, currentStep),
    main: {
      lines: mappedLines,
      lineCount: lines.length,
      linesTruncated: lines.length > MAX_LINES,
      totals: [
        { label: "Subtotal", value: numOrNull(note.subtotal) },
        { label: "Tax", value: numOrNull(note.taxAmount) },
        { label: "Note amount", value: numOrNull(note.amount), emphasis: true },
        { label: "Applied", value: numOrNull(note.appliedAmount) },
      ],
      addresses: [],
      attachments: attachmentsFrom(note.documents),
      meta: [
        { label: "Note date", value: strOrNull(note.noteDate) },
        { label: "Reason", value: strOrNull(note.reason) },
        { label: "Applied to invoice", value: strOrNull(note.appliedInvoiceNumber) },
        { label: "Source", value: strOrNull(note.source) },
      ],
    },
    technicalSections: [
      {
        id: "identifiers",
        label: "Internal identifiers",
        rows: [
          { label: "Note ID", value: note.id },
          { label: "Invoice ID", value: strOrNull(note.invoiceId) ?? "Not available" },
          {
            label: "Purchase invoice ID",
            value: strOrNull(note.purchaseInvoiceId) ?? "Not available",
          },
        ],
      },
    ],
    related: [],
  };
}

/** Bounded audit lookup for a single document (GSI2 query, capped, filtered). */
async function auditForDoc(docId: string): Promise<DocumentEnvelope["side"]["audit"]> {
  try {
    const entries = await AuditLog.list({ limit: 300 });
    return entries
      .filter((e) => {
        if (e.target && e.target === docId) return true;
        const detail = (e.detail ?? {}) as Record<string, unknown>;
        return (
          detail.docId === docId ||
          detail.invoiceId === docId ||
          detail.purchaseInvoiceId === docId ||
          detail.salesOrderId === docId
        );
      })
      .slice(0, MAX_AUDIT)
      .map((e) => ({
        id: e.id,
        action: e.action,
        actor: e.actorEmail ?? "System",
        createdAt: e.createdAt,
      }));
  } catch {
    return [];
  }
}

function withDocumentDeepLinks(related: Normalized["related"]): Normalized["related"] {
  return related.map((r) => ({
    ...r,
    deepLink: r.deepLink ?? null,
  }));
}

/**
 * Load one document's unified envelope.
 * @param roles signed-in user's roles (drives technical-detail visibility)
 * @returns null when the document does not exist
 */
export async function getDocumentEnvelope(opts: {
  docType: DocumentType;
  docId: string;
  roles: string[];
}): Promise<DocumentEnvelope | null> {
  const { docType, docId, roles } = opts;

  let normalised: Normalized | null = null;

  switch (docType) {
    case "sales_order": {
      const so = await GoodsSO.get(docId);
      if (so) {
        normalised = salesOrderEnvelope(so);
        if (so.customerId && !normalised.related.some((r) => r.id === so.customerId)) {
          normalised.related.push({
            type: "customer",
            id: so.customerId,
            number: so.customerName ?? null,
            deepLink: `/app/debtors`,
          });
        }
      }
      break;
    }
    case "purchase_order": {
      const po = await GoodsPO.get(docId);
      if (po) {
        normalised = purchaseOrderEnvelope(po);
        if (po.supplierId) {
          normalised.related.push({
            type: "supplier",
            id: po.supplierId,
            number: po.supplierName ?? null,
            deepLink: `/app/suppliers`,
          });
        }
      }
      break;
    }
    case "sales_invoice": {
      const inv = await Invoice.get(docId);
      if (inv) {
        normalised = salesInvoiceEnvelope(inv);
        if (inv.purchaseOrderId) {
          normalised.related.push({
            type: "sales_order",
            id: inv.purchaseOrderId,
            number: null,
            deepLink: `/app/document/sales_order/${inv.purchaseOrderId}`,
          });
        }
      }
      break;
    }
    case "purchase_invoice": {
      const inv = await PurchaseInvoice.get(docId);
      if (inv) {
        normalised = purchaseInvoiceEnvelope(inv);
        if (inv.goodsPurchaseOrderId) {
          normalised.related.push({
            type: "purchase_order",
            id: inv.goodsPurchaseOrderId,
            number: inv.goodsPoNumber ?? null,
            deepLink: `/app/document/purchase_order/${inv.goodsPurchaseOrderId}`,
          });
        }
      }
      break;
    }
    case "dispatch": {
      const d = await GoodsDispatch.get(docId);
      if (d) {
        normalised = dispatchEnvelope(d);
        if (d.goodsSalesOrderId) {
          normalised.related.push({
            type: "sales_order",
            id: d.goodsSalesOrderId,
            number: d.soNumber ?? null,
            deepLink: `/app/document/sales_order/${d.goodsSalesOrderId}`,
          });
        }
        if (d.linkedSalesInvoiceId) {
          normalised.related.push({
            type: "sales_invoice",
            id: d.linkedSalesInvoiceId,
            number: d.linkedSalesInvoiceNumber ?? null,
            deepLink: `/app/document/sales_invoice/${d.linkedSalesInvoiceId}`,
          });
        }
      }
      break;
    }
    case "credit_note": {
      const note = await CDNote.get(docId);
      if (note) {
        normalised = creditNoteEnvelope(note);
        if (note.invoiceId) {
          normalised.related.push({
            type: "sales_invoice",
            id: note.invoiceId,
            number: note.appliedInvoiceNumber ?? null,
            deepLink: `/app/document/sales_invoice/${note.invoiceId}`,
          });
        }
        if (note.purchaseInvoiceId) {
          normalised.related.push({
            type: "purchase_invoice",
            id: note.purchaseInvoiceId,
            number: null,
            deepLink: `/app/document/purchase_invoice/${note.purchaseInvoiceId}`,
          });
        }
      }
      break;
    }
  }

  if (!normalised) return null;

  // Document-scoped timeline query (bounded by MAX_TIMELINE).
  const timelineEntries = (await DocTimeline.listForDoc(docType, docId)).slice(-MAX_TIMELINE);

  const audit = await auditForDoc(docId);
  const showTechnical = technicalVisibleFor(roles);

  return {
    docType,
    docId,
    asOf: new Date().toISOString(),
    header: normalised.header,
    progress: normalised.progress,
    main: normalised.main,
    technical: {
      visible: showTechnical,
      sections: showTechnical ? normalised.technicalSections : [],
    },
    side: {
      nextAction: normalised.header.primaryAction,
      timeline: timelineEntries.map((e) => ({
        id: e.id,
        kind: e.kind,
        actor: e.actorEmail ?? "System",
        text: e.text,
        createdAt: e.createdAt,
      })),
      comments: timelineEntries
        .filter((e) => e.kind === "note" && e.text)
        .map((e) => ({
          id: e.id,
          actor: e.actorEmail ?? "System",
          text: String(e.text),
          createdAt: e.createdAt,
        })),
      related: withDocumentDeepLinks(normalised.related),
      audit,
    },
  };
}
