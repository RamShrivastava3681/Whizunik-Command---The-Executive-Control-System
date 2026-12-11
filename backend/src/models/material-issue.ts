import { v4 as uuid } from "uuid";
import * as db from "../dynamodb.js";
import { fyTag, nextInSeries } from "../lib/doc-series.js";

export type MaterialIssueStatus = "draft" | "confirmed" | "cancelled";

export interface MaterialIssueLine {
  componentProductId: string | null;
  componentSku: string | null;
  componentName: string;
  unitOfMeasure: string;
  requiredQty: number;
  issueQty: number;
  unitCost: number;
  /** Stock movement id created for this line (when confirmed). */
  stockMovementId: string | null;
  notes: string | null;
}

export interface MaterialIssue {
  pk: string; sk: string; gsi1pk: string; gsi1sk: string; gsi2pk: string; gsi2sk: string;
  entityType: "MaterialIssue";
  id: string; clientId: string;
  /** Auto-generated (MI-XXXXXXXX / ADV-<FY>-MI-<NNN>). */
  issueNumber: string;
  workOrderId: string;
  woNumber: string | null;
  productId: string | null;
  productSku: string | null;
  productName: string | null;
  warehouse: string | null;
  issueDate: string;
  issuedById: string | null;
  issuedBy: string | null;
  notes: string | null;
  documents: any[];
  status: MaterialIssueStatus;
  /** True once stock-out movements created (confirm idempotency). */
  stockDebited: boolean;
  debitedAt: string | null;
  debitedBy: string | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
  lines: MaterialIssueLine[];
  totalQty: number;
  totalValue: number;
  createdAt: string; updatedAt: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function normalizeLines(lines: MaterialIssueLine[]): MaterialIssueLine[] {
  return (lines ?? []).map((l) => ({
    componentProductId: l.componentProductId || null,
    componentSku: l.componentSku ?? null,
    componentName: l.componentName || "",
    unitOfMeasure: l.unitOfMeasure || "unit",
    requiredQty: Number(l.requiredQty) || 0,
    issueQty: Number(l.issueQty) || 0,
    unitCost: Number(l.unitCost) || 0,
    stockMovementId: l.stockMovementId || null,
    notes: l.notes || null,
  }));
}

function computeIssueTotals(lines: MaterialIssueLine[]): { totalQty: number; totalValue: number } {
  const totalQty = round2(lines.reduce((s, l) => s + l.issueQty, 0));
  const totalValue = round2(lines.reduce((s, l) => s + l.issueQty * l.unitCost, 0));
  return { totalQty, totalValue };
}

export async function nextIssueNumber(clientId: string, date?: string | null): Promise<string> {
  const prefix = `ADV-${fyTag(date)}-MI-`;
  const issues = await list(clientId);
  return nextInSeries(prefix, (issues as MaterialIssue[]).map((i) => i.issueNumber));
}

export async function list(clientId?: string) {
  if (clientId) {
    const { items } = await db.queryByGSI1(clientId, { entityType: "MaterialIssue", limit: 500, reverse: true });
    return items as MaterialIssue[];
  }
  return db.scanByType("MaterialIssue", { limit: 2000 }) as Promise<MaterialIssue[]>;
}

export async function get(id: string) {
  return db.getItem(`MATERIAL_ISSUE#${id}`) as Promise<MaterialIssue | null>;
}

export async function create(
  data: Partial<MaterialIssue> & { clientId: string; workOrderId: string; lines: MaterialIssueLine[] },
) {
  const id = uuid();
  const now = db.nowISO();
  const lines = normalizeLines((data.lines ?? []) as MaterialIssueLine[]);
  const totals = computeIssueTotals(lines);
  const status: MaterialIssueStatus = data.status && ["draft", "confirmed", "cancelled"].includes(data.status)
    ? data.status
    : "draft";
  const item: MaterialIssue = {
    pk: `MATERIAL_ISSUE#${id}`,
    sk: `MATERIAL_ISSUE#${id}`,
    gsi1pk: `CLIENT#${data.clientId}`,
    gsi1sk: `MaterialIssue#${now}`,
    gsi2pk: "MaterialIssue",
    gsi2sk: `MaterialIssue#${id}`,
    entityType: "MaterialIssue",
    id,
    clientId: data.clientId,
    issueNumber: data.issueNumber || (await nextIssueNumber(data.clientId, data.issueDate || null)),
    workOrderId: data.workOrderId,
    woNumber: data.woNumber || null,
    productId: data.productId || null,
    productSku: data.productSku || null,
    productName: data.productName || null,
    warehouse: data.warehouse || null,
    issueDate: data.issueDate || db.todayDate(),
    issuedById: data.issuedById || null,
    issuedBy: data.issuedBy || null,
    notes: data.notes || null,
    documents: data.documents || [],
    status,
    stockDebited: data.status === "confirmed" || data.stockDebited === true,
    debitedAt: data.debitedAt || null,
    debitedBy: data.debitedBy || null,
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

export async function update(id: string, updates: Partial<MaterialIssue>) {
  const current = await get(id);
  if (!current) throw new Error("Material issue not found");
  const patch: Record<string, any> = { updatedAt: db.nowISO() };
  const allowed = [
    "issueNumber", "workOrderId", "woNumber", "productId", "productSku", "productName",
    "warehouse", "issueDate", "issuedById", "issuedBy", "notes", "documents", "status",
    "stockDebited", "debitedAt", "debitedBy", "cancelledAt", "cancelledBy", "lines",
    "totalQty", "totalValue",
  ];
  for (const k of allowed) {
    if ((updates as any)[k] !== undefined) patch[k] = (updates as any)[k];
  }
  if (updates.lines !== undefined) {
    patch.lines = normalizeLines(updates.lines as MaterialIssueLine[]);
    Object.assign(patch, computeIssueTotals(patch.lines));
  }
  return db.updateItem(`MATERIAL_ISSUE#${id}`, `MATERIAL_ISSUE#${id}`, patch);
}

export async function remove(id: string) {
  return db.deleteItem(`MATERIAL_ISSUE#${id}`);
}

/** Atomic draft → confirmed flip. Returns the updated item or null if already confirmed/cancelled. */
export async function flipToConfirmed(id: string, debitedBy: string) {
  return db.updateItemIf(
    `MATERIAL_ISSUE#${id}`,
    `MATERIAL_ISSUE#${id}`,
    {
      status: "confirmed",
      stockDebited: true,
      debitedAt: db.nowISO(),
      debitedBy,
      updatedAt: db.nowISO(),
    },
    "#status = :draft",
    { ":draft": "draft" },
    true,
    { "#status": "status" },
  ) as Promise<MaterialIssue | null>;
}

/** Atomic → cancelled flip. */
export async function flipToCancelled(id: string, cancelledBy: string) {
  return db.updateItemIf(
    `MATERIAL_ISSUE#${id}`,
    `MATERIAL_ISSUE#${id}`,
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
  ) as Promise<MaterialIssue | null>;
}
