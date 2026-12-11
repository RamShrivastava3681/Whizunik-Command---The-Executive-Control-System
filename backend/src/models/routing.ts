import { v4 as uuid } from "uuid";
import * as db from "../dynamodb.js";
import { fyTag, nextInSeries } from "../lib/doc-series.js";

export type RoutingStatus = "draft" | "active" | "obsolete";

export interface RoutingOperation {
  operationId: string;
  operationNo: number;
  operationName: string;
  workCenterId: string | null;
  workCenterName: string | null;
  /** Fixed setup time per batch (minutes). */
  setupTimeMinutes: number;
  /** Variable run time per unit (minutes). */
  runTimeMinutesPerUnit: number;
  /** Queue / wait time before operation (minutes). */
  queueTimeMinutes: number;
  /** Move time after operation (minutes). */
  moveTimeMinutes: number;
  /** Whether this operation is optional. */
  isOptional: boolean;
  notes: string | null;
}

export interface Routing {
  pk: string; sk: string; gsi1pk: string; gsi1sk: string; gsi2pk: string; gsi2sk: string;
  entityType: "Routing";
  id: string; clientId: string;
  /** Auto-generated (ADV-<FY>-ROUTE-<NNN>). */
  routingNumber: string;
  productId: string;
  productSku: string | null;
  productName: string | null;
  description: string | null;
  version: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  isDefault: boolean;
  status: RoutingStatus;
  /** Operations in sequence. */
  operations: RoutingOperation[];
  /** Computed total lead time minutes per unit (excl. setup amortisation). */
  totalRunMinutesPerUnit: number;
  /** Computed total setup minutes per batch. */
  totalSetupMinutes: number;
  createdById: string | null;
  createdByName: string | null;
  notes: string | null;
  createdAt: string; updatedAt: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function normalizeOperations(ops: RoutingOperation[]): RoutingOperation[] {
  return (ops ?? []).map((o, i) => ({
    operationId: o.operationId || `OP${i + 1}`,
    operationNo: o.operationNo ?? (i + 1) * 10,
    operationName: o.operationName || `Operation ${i + 1}`,
    workCenterId: o.workCenterId || null,
    workCenterName: o.workCenterName || null,
    setupTimeMinutes: Number(o.setupTimeMinutes) || 0,
    runTimeMinutesPerUnit: Number(o.runTimeMinutesPerUnit) || 0,
    queueTimeMinutes: Number(o.queueTimeMinutes) || 0,
    moveTimeMinutes: Number(o.moveTimeMinutes) || 0,
    isOptional: o.isOptional === true,
    notes: o.notes || null,
  })).sort((a, b) => a.operationNo - b.operationNo);
}

function computeRoutingTotals(ops: RoutingOperation[]): { totalRunMinutesPerUnit: number; totalSetupMinutes: number } {
  const totalRunMinutesPerUnit = round2(
    ops.reduce((s, o) => s + o.runTimeMinutesPerUnit, 0),
  );
  const totalSetupMinutes = round2(ops.reduce((s, o) => s + o.setupTimeMinutes, 0));
  return { totalRunMinutesPerUnit, totalSetupMinutes };
}

export async function nextRoutingNumber(clientId: string, date?: string | null): Promise<string> {
  const prefix = `ADV-${fyTag(date)}-ROUTE-`;
  const routings = await list(clientId);
  return nextInSeries(prefix, (routings as Routing[]).map((r) => r.routingNumber));
}

export async function list(clientId?: string) {
  if (clientId) {
    const { items } = await db.queryByGSI1(clientId, { entityType: "Routing", limit: 500, reverse: true });
    return items as Routing[];
  }
  return db.scanByType("Routing", { limit: 2000 }) as Promise<Routing[]>;
}

export async function get(id: string) {
  return db.getItem(`ROUTING#${id}`) as Promise<Routing | null>;
}

export async function create(
  data: Partial<Routing> & { clientId: string; productId: string },
) {
  const id = uuid();
  const now = db.nowISO();
  const operations = normalizeOperations((data.operations ?? []) as RoutingOperation[]);
  const totals = computeRoutingTotals(operations);
  const status: RoutingStatus = data.status && ["draft", "active", "obsolete"].includes(data.status)
    ? data.status
    : "draft";
  const item: Routing = {
    pk: `ROUTING#${id}`,
    sk: `ROUTING#${id}`,
    gsi1pk: `CLIENT#${data.clientId}`,
    gsi1sk: `Routing#${now}`,
    gsi2pk: "Routing",
    gsi2sk: `Routing#${id}`,
    entityType: "Routing",
    id,
    clientId: data.clientId,
    routingNumber: data.routingNumber || (await nextRoutingNumber(data.clientId, data.effectiveFrom || null)),
    productId: data.productId,
    productSku: data.productSku || null,
    productName: data.productName || null,
    description: data.description || null,
    version: data.version || "1.0",
    effectiveFrom: data.effectiveFrom || null,
    effectiveTo: data.effectiveTo || null,
    isDefault: data.isDefault === true,
    status,
    operations,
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

export async function update(id: string, updates: Partial<Routing>) {
  const current = await get(id);
  if (!current) throw new Error("Routing not found");
  const patch: Record<string, any> = { updatedAt: db.nowISO() };
  const allowed = [
    "routingNumber", "productId", "productSku", "productName", "description", "version",
    "effectiveFrom", "effectiveTo", "isDefault", "status", "operations",
    "totalRunMinutesPerUnit", "totalSetupMinutes", "createdById", "createdByName", "notes",
  ];
  for (const k of allowed) {
    if ((updates as any)[k] !== undefined) patch[k] = (updates as any)[k];
  }
  if (updates.operations !== undefined) {
    patch.operations = normalizeOperations(updates.operations as RoutingOperation[]);
    Object.assign(patch, computeRoutingTotals(patch.operations));
  }
  return db.updateItem(`ROUTING#${id}`, `ROUTING#${id}`, patch);
}

export async function remove(id: string) {
  return db.deleteItem(`ROUTING#${id}`);
}

export async function getActiveForProduct(clientId: string, productId: string): Promise<Routing | null> {
  const all = await list(clientId);
  const mine = (all as Routing[]).filter((r) => r.productId === productId);
  const now = db.todayDate();
  const active = mine.find(
    (r) => r.status === "active" && r.isDefault &&
      (!r.effectiveFrom || r.effectiveFrom <= now) &&
      (!r.effectiveTo || r.effectiveTo >= now),
  );
  if (active) return active;
  return mine.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0] ?? null;
}
