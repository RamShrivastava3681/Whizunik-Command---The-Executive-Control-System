import { beforeEach, describe, expect, it, vi } from "vitest";
import * as GoodsSO from "../../models/goods-sales-order.js";
import * as Invoice from "../../models/invoice.js";
import * as DocTimeline from "../../models/doc-timeline.js";
import * as AuditLog from "../../models/audit-log.js";
import { getDocumentEnvelope } from "../document-detail.service.js";

const SALES_ORDER = {
  id: "so-1",
  soNumber: "SO-1042",
  orderDate: "2026-12-01",
  customerId: "cust-1",
  customerName: "Apex Retail",
  status: "confirmed",
  warehouseStatus: "approved",
  salespersonName: "Ops Desk",
  billingAddress: "12 MG Road, Bengaluru",
  deliveryAddress: "12 MG Road, Bengaluru",
  expectedDispatchDate: "2026-12-09",
  lines: [
    { name: "Cotton Shirt", sku: "SKU-1", quantity: 10, unit: "pc", unitPrice: 500, gstRate: 5, lineTotal: 5000 },
  ],
  documents: [],
  subtotal: 4762,
  gstTotal: 238,
  grandTotal: 5000,
} as any;

describe("document-detail.service", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("normalises a sales order into the shared document envelope", async () => {
    vi.spyOn(GoodsSO, "get").mockResolvedValue(SALES_ORDER);
    vi.spyOn(DocTimeline, "listForDoc").mockResolvedValue([]);
    vi.spyOn(AuditLog, "list").mockResolvedValue([]);

    const doc = await getDocumentEnvelope({
      docType: "sales_order",
      docId: "so-1",
      roles: ["factor_admin"],
    });

    expect(doc).not.toBeNull();
    expect(doc!.header.typeLabel).toBe("Sales Order");
    expect(doc!.header.number).toBe("SO-1042");
    expect(doc!.header.partyName).toBe("Apex Retail");
    expect(doc!.header.statusLabel).toBe("Confirmed");
    // Only the steps relevant to a sales order are returned.
    expect(doc!.progress.steps.map((s) => s.id)).toEqual([
      "created",
      "reviewed",
      "approved",
      "fulfilled",
      "invoiced",
      "paid",
    ]);
    expect(doc!.main.lines).toHaveLength(1);
    expect(doc!.main.lines[0].lineTotal).toBe(5000);
    expect(doc!.header.primaryAction?.label).toBe("Create dispatch");
    expect(doc!.side.nextAction?.deepLink).toBe("/app/dispatches?createFromSo=so-1");
    expect(doc!.technical.visible).toBe(true);
  });

  it("hides technical payloads from sales reps", async () => {
    vi.spyOn(GoodsSO, "get").mockResolvedValue(SALES_ORDER);
    vi.spyOn(DocTimeline, "listForDoc").mockResolvedValue([]);
    vi.spyOn(AuditLog, "list").mockResolvedValue([]);

    const doc = await getDocumentEnvelope({
      docType: "sales_order",
      docId: "so-1",
      roles: ["sales_rep"],
    });

    expect(doc!.technical.visible).toBe(false);
    expect(doc!.technical.sections).toHaveLength(0);
  });

  it("exposes IRN and E-Way bill payloads for invoices in collapsible sections", async () => {
    vi.spyOn(Invoice, "get").mockResolvedValue({
      id: "inv-1",
      invoiceNumber: "INV-2088",
      status: "issued",
      issueDate: "2026-12-02",
      dueDate: "2026-12-31",
      amount: 11800,
      subtotal: 10000,
      taxAmount: 1800,
      lineItems: [{ description: "Laptop", quantity: 1, unitPrice: 10000, gstRate: 18, lineTotal: 11800 }],
      documents: [],
      irn: null,
      ewbNumber: null,
    } as any);
    vi.spyOn(DocTimeline, "listForDoc").mockResolvedValue([]);
    vi.spyOn(AuditLog, "list").mockResolvedValue([]);

    const doc = await getDocumentEnvelope({
      docType: "sales_invoice",
      docId: "inv-1",
      roles: ["treasury"],
    });

    expect(doc!.header.primaryAction?.label).toBe("Upload IRN");
    expect(doc!.technical.sections.map((s) => s.id)).toEqual(["irn", "eway", "tally"]);
    expect(doc!.progress.steps.map((s) => s.id)).toEqual([
      "created",
      "approved",
      "invoiced",
      "paid",
    ]);
  });

  it("returns null for an unknown document", async () => {
    vi.spyOn(GoodsSO, "get").mockResolvedValue(null);

    const doc = await getDocumentEnvelope({
      docType: "sales_order",
      docId: "missing",
      roles: ["factor_admin"],
    });

    expect(doc).toBeNull();
  });
});
