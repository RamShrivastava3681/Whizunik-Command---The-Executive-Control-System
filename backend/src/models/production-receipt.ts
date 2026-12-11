import { v4 as uuid } from "uuid";
import * as db from "../dynamodb.js";
import { fyTag, nextInSeries } from "../lib/doc-series.js";

export type ProductionReceiptStatus = "draft" | "confirmed" | "cancelled";

export interface ProductionReceiptLine {
  finishedGoodProductId: string | null;
  finishedGoodSku: string | null;
  finishedGoodName: string;
  unitOfMeasure: string;
  plannedQty: number;
  receiptQty: number;
  scrappedQty: number;
  unitCost: number;
  /** Stock movement id created for this line (when confirmed). */
  stockMovementId: string | null;
  notes: string | null;
}

export interface ProductionReceipt {
  pk: string; sk: string; gsi1pk: string; gsi1sk: string; gsi2pk: string; gsi2sk: string;
  entityType: "ProductionReceipt";
  id: string; clientId: string;
  /** Auto-generated (PR-XXXXXXXX / ADV-<FY>-PR-<NNN>). */
  receiptNumber: string;
  workOrderId: string;
  woNumber: string | null;
  productId: string | null;
  productSku: string | null;
  productName: string | null;
  warehouse: string | null;
  receiptDate: string;
  receivedById: string | null;
  receivedBy: string | null;
  notes: string | null;
  documents: any[];
  status: ProductionReceiptStatus;
  /** True once stock-in movements created (confirm idempotency). */
  stockCredited: boolean;
  creditedAt: string | null;
  creditedBy: string | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
  lines: ProductionReceiptLine[];
  totalQty: number;
  totalValue: number;
  createdAt: string; updatedAt: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function normalizeLines(lines: ProductionReceiptLine[]): ProductionReceiptLine[] {
  return (lines ?? []).map((l) => ({
    finishedGoodProductId: l.finishedGoodProductId || null,
    finishedGoodSku: l.finishedGoodSku ?? null,
    finishedGoodName: l.finishedGoodName || "",
    unitOfMeasure: l.unitOfMeasure || "unit",
    plannedQty: Number(l.plannedQty) || 0,
    receiptQty: Number(l.receiptQty) || 0,
    scrappedQty: Number(l.scrappedQty) || 0,
    unitCost: Number(l.unitCost) || 0,
    stockMovementId: l.stockMovementId || null,
    notes: l.notes || null,
  }));
}

function computeReceiptTotals(lines: ProductionReceiptLine[]): { totalQty: number; totalValue: number } {
  const totalQty = round2(lines.reduce((s, l) => s + l.receiptQty, 0));
  const totalValue = round2(lines.reduce((s, l) => s + l.receiptQty * l.unitCost, 0));
  return { totalQty, totalValue };
}

export async function nextReceiptNumber(clientId: string, date?: string | null): Promise<string> {
  const prefix = `ADV-${fyTag(date)}-PR-`;
  const receipts = await list(clientId);
  return nextInSeries(prefix, (receipts as ProductionReceipt[]).map((r) => r.receiptNumber));
}

export async function list(clientId?: string) {
  if (clientId) {
    const { items } = await db.queryByGSI1(clientId, { entityType: "ProductionReceipt", limit: 500, reverse: true });
    return items as ProductionReceipt[];
  }
  return db.scanByType("ProductionReceipt", { limit: 2000 }) as Promise<ProductionReceipt[]>;
}

export async function get(id: string) {
  return db.getItem(`PRODUCTION_RECEIPT#${id}`) as Promise<ProductionReceipt | null>;
}

export async function create(
  data: Partial<ProductionReceipt> & { clientId: string; workOrderId: string; lines: ProductionReceiptLine[] },
) {
  const id = uuid();
  const now = db.nowISO();
  const lines = normalizeLines((data.lines ?? []) as ProductionReceiptLine[]);
  const totals = computeReceiptTotals(lines);
  const status: ProductionReceiptStatus = data.status && ["draft", "confirmed", "cancelled"].includes(data.status)
    ? data.status
    : "draft";
  const item: ProductionReceipt = {
    pk: `PRODUCTION_RECEIPT#${id}`,
    sk: `PRODUCTION_RECEIPT#${id}`,
    gsi1pk: `CLIENT#${data.clientId}`,
    gsi1sk: `ProductionReceipt#${now}`,
    gsi2pk: "ProductionReceipt",
    gsi2sk: `ProductionReceipt#${id}`,
    entityType: "ProductionReceipt",
    id,
    clientId: data.clientId,
    receiptNumber: data.receiptNumber || (await nextReceiptNumber(data.clientId, data.receiptDate || null)),
    workOrderId: data.workOrderId,
    woNumber: data.woNumber || null,
    productId: data.productId || null,
    productSku: data.productSku || null,
    productName: data.productName || null,
    warehouse: data.warehouse || null,
    receiptDate: data.receiptDate || db.todayDate(),
    receivedById: data.receivedById || null,
    receivedBy: data.receivedBy || null,
    notes: data.notes || null,
    documents: data.documents || [],
    status,
    stockCredited: data.status === "confirmed" || data.stockCredited === true,
    creditedAt: data.creditedAt || null,
    creditedBy: data.creditedBy || null,
    cancelledAt: data.cancelledAt || null,
    cancelledBy: data.cancelledBy || null,
    lines,
    ...totals,
    createdAt: now,
    updatedAt: now,
  };
  await db.putItem(item);
  return item;
}

export async function update(id: string, updates: Partial<ProductionReceipt>) {
  const current = await get(id);
  if (!current) throw new Error("Production receipt not found");
  const patch: Record<string, any> = { updatedAt: db.nowISO() };
  const allowed = [
    "receiptNumber", "workOrderId", "woNumber", "productId", "productSku", "productName",
    "warehouse", "receiptDate", "receivedById", "receivedBy", "notes", "documents", "status",
    "stockCredited", "creditedAt", "creditedBy", "cancelledAt", "cancelledBy", "lines",
    "totalQty", "totalValue",
  ];
  for (const k of allowed) {
    if ((updates as any)[k] !== undefined) patch[k] = (updates as any)[k];
  }
  if (updates.lines !== undefined) {
    patch.lines = normalizeLines(updates.lines as ProductionReceiptLine[]);
    Object.assign(patch, computeReceiptTotals(patch.lines));
  }
  return db.updateItem(`PRODUCTION_RECEIPT#${id}`, `PRODUCTION_RECEIPT#${id}`, patch);
}

export async function remove(id: string) {
  return db.deleteItem(`PRODUCTION_RECEIPT#${id}`);
}

/** Atomic draft → confirmed flip. Returns the updated item or null if already confirmed/cancelled. */
export async function flipToConfirmed(id: string, creditedBy: string) {
  return db.updateItemIf(
    `PRODUCTION_RECEIPT#${id}`,
    `PRODUCTION_RECEIPT#${id}`,
    {
      status: "confirmed",
      stockCredited: true,
      creditedAt: db.nowISO(),
      creditedBy,
      updatedAt: db.nowISO(),
    },
    "#status = :draft",
    { ":draft": "draft" },
    true,
    { "#status": "status" },
  ) as Promise<ProductionReceipt | null>;
}

/** Atomic → cancelled flip. */
export async function flipToCancelled(id: string, cancelledBy: string) {
  return db.updateItemIf(
    `PRODUCTION_RECEIPT#${id}`,
    `PRODUCTION_RECEIPT#${id}`,
    {
      status: "cancelled",
      cancelledAt: db.nowISO(),
      cancelledBy,
      updatedAt: db.nowISO(),
    },
    "#status <> :cancelled",
    { ":cancelled": "cancelled" },
    true,
    { "#status": "status" },
  ) as Promise<ProductionReceipt | null>;
}
