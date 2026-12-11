import { v4 as uuid } from "uuid";
import * as db from "../dynamodb.js";
import { fyTag, nextInSeries } from "../lib/doc-series.js";

export type BomStatus = "draft" | "active" | "obsolete";

export interface BomLine {
  /** Auto-generated line id. */
  lineId: string;
  /** Sequence within the BOM. */
  lineNo: number;
  /** Component product (must exist in catalogue). */
  componentProductId: string | null;
  /** Component SKU snapshot. */
  componentSku: string | null;
  /** Component name snapshot. */
  componentName: string;
  /** Quantity of this component required per 1 unit of parent. */
  quantityPerUnit: number;
  /** Unit of measure snapshot. */
  unitOfMeasure: string;
  /** Scrap / loss percentage applied to this component (0–100). */
  scrapPercent: number;
  /** Phase / operation step this component is consumed at (optional routing tie). */
  operationNo: number | null;
  /** Notes specific to this line. */
  notes: string | null;
}

export interface Bom {
  pk: string; sk: string; gsi1pk: string; gsi1sk: string; gsi2pk: string; gsi2sk: string;
  entityType: "Bom";
  id: string; clientId: string;
  /** Auto-generated (ADV-<FY>-BOM-<NNN>). */
  bomNumber: string;
  /** Parent / finished-good product this BOM builds. */
  productId: string;
  /** Parent SKU snapshot. */
  productSku: string | null;
  /** Parent name snapshot. */
  productName: string | null;
  /** Description. */
  description: string | null;
  /** BOM version (e.g. "1.0", "1.1"). */
  version: string;
  /** Effective from date. */
  effectiveFrom: string | null;
  /** Effective to date (null = open-ended). */
  effectiveTo: string | null;
  /** Whether this is the default/active BOM for the product. */
  isDefault: boolean;
  status: BomStatus;
  /** Base quantity the BOM is defined for (usually 1). */
  baseQuantity: number;
  /** Component lines. */
  lines: BomLine[];
  /** Computed total component cost (snapshot, recomputed on save). */
  totalMaterialCost: number;
  /** Who last touched the BOM. */
  createdById: string | null;
  createdByName: string | null;
  notes: string | null;
  createdAt: string; updatedAt: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function normalizeLines(lines: BomLine[]): BomLine[] {
  return (lines ?? []).map((l, i) => ({
    lineId: l.lineId || `L${i + 1}`,
    lineNo: l.lineNo ?? i + 1,
    componentProductId: l.componentProductId || null,
    componentSku: l.componentSku ?? null,
    componentName: l.componentName || "",
    quantityPerUnit: Number(l.quantityPerUnit) || 0,
    unitOfMeasure: l.unitOfMeasure || "unit",
    scrapPercent: Math.min(100, Math.max(0, Number(l.scrapPercent) || 0)),
    operationNo: l.operationNo ?? null,
    notes: l.notes || null,
  }));
}

export function computeBomTotals(lines: BomLine[]): { totalMaterialCost: number } {
  // Cost is stored per-component at the catalogue unitCost; here we only track
  // the line count & qty basis. Dollar costing is computed at MRP/Work Order
  // time using live catalogue unitCost so price changes flow through.
  const totalQty = lines.reduce((s, l) => s + l.quantityPerUnit, 0);
  return { totalMaterialCost: round2(totalQty) };
}

/** Next BOM number in the ADV-<FY>-BOM- series. */
export async function nextBomNumber(clientId: string, date?: string | null): Promise<string> {
  const prefix = `ADV-${fyTag(date)}-BOM-`;
  const boms = await list(clientId);
  return nextInSeries(prefix, (boms as Bom[]).map((b) => b.bomNumber));
}

export async function list(clientId?: string) {
  if (clientId) {
    const { items } = await db.queryByGSI1(clientId, { entityType: "Bom", limit: 500, reverse: true });
    return items as Bom[];
  }
  return db.scanByType("Bom", { limit: 2000 }) as Promise<Bom[]>;
}

export async function get(id: string) {
  return db.getItem(`BOM#${id}`) as Promise<Bom | null>;
}

export async function create(
  data: Partial<Bom> & { clientId: string; productId: string },
) {
  const id = uuid();
  const now = db.nowISO();
  const lines = normalizeLines((data.lines ?? []) as BomLine[]);
  const totals = computeBomTotals(lines);
  const status: BomStatus = data.status && ["draft", "active", "obsolete"].includes(data.status)
    ? data.status
    : "draft";
  const item: Bom = {
    pk: `BOM#${id}`,
    sk: `BOM#${id}`,
    gsi1pk: `CLIENT#${data.clientId}`,
    gsi1sk: `Bom#${now}`,
    gsi2pk: "Bom",
    gsi2sk: `Bom#${id}`,
    entityType: "Bom",
    id,
    clientId: data.clientId,
    bomNumber: data.bomNumber || (await nextBomNumber(data.clientId, data.effectiveFrom || null)),
    productId: data.productId,
    productSku: data.productSku || null,
    productName: data.productName || null,
    description: data.description || null,
    version: data.version || "1.0",
    effectiveFrom: data.effectiveFrom || null,
    effectiveTo: data.effectiveTo || null,
    isDefault: data.isDefault === true,
    status,
    baseQuantity: Number(data.baseQuantity) || 1,
    lines,
    ...totals,
    createdById: data.createdById || null,
    createdByName: data.createdByName || null,
    notes: data.notes || null,
    createdAt: now,
    updatedAt: now,
  };
  await db.putItem(item);
  return item;
}

export async function update(id: string, updates: Partial<Bom>) {
  const current = await get(id);
  if (!current) throw new Error("BOM not found");
  const patch: Record<string, any> = { updatedAt: db.nowISO() };
  const allowed = [
    "bomNumber", "productId", "productSku", "productName", "description", "version",
    "effectiveFrom", "effectiveTo", "isDefault", "status", "baseQuantity", "lines",
    "totalMaterialCost", "createdById", "createdByName", "notes",
  ];
  for (const k of allowed) {
    if ((updates as any)[k] !== undefined) patch[k] = (updates as any)[k];
  }
  if (updates.lines !== undefined) {
    patch.lines = normalizeLines(updates.lines as BomLine[]);
    Object.assign(patch, computeBomTotals(patch.lines));
  }
  return db.updateItem(`BOM#${id}`, `BOM#${id}`, patch);
}

export async function remove(id: string) {
  return db.deleteItem(`BOM#${id}`);
}

/** Returns the active (default) BOM for a product, or the most recent draft. */
export async function getActiveForProduct(clientId: string, productId: string): Promise<Bom | null> {
  const all = await list(clientId);
  const mine = (all as Bom[]).filter((b) => b.productId === productId);
  const now = db.todayDate();
  const active = mine.find(
    (b) => b.status === "active" && b.isDefault &&
      (!b.effectiveFrom || b.effectiveFrom <= now) &&
      (!b.effectiveTo || b.effectiveTo >= now),
  );
  if (active) return active;
  return mine.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0] ?? null;
}
