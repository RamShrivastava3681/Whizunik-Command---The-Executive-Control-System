import { v4 as uuid } from "uuid";
import * as db from "../dynamodb.js";
import { fyTag, nextInSeries } from "../lib/doc-series.js";

export type WorkCenterStatus = "active" | "inactive";

export interface WorkCenter {
  pk: string; sk: string; gsi1pk: string; gsi1sk: string; gsi2pk: string; gsi2sk: string;
  entityType: "WorkCenter";
  id: string; clientId: string;
  /** Auto-generated (ADV-<FY>-WC-<NNN>). */
  workCenterNumber: string;
  /** Code (e.g. "WC-01", "ASSEMBLY"). */
  code: string;
  name: string;
  description: string | null;
  /** Work center type: machine / labour / subcontract / outsourced. */
  type: "machine" | "labour" | "subcontract" | "outsourced";
  /** Daily capacity in hours (or units, depending on uom). */
  capacityPerDay: number;
  /** Efficiency factor (0–100). */
  efficiencyPercent: number;
  /** Cost per hour (used for costing). */
  costPerHour: number;
  /** Unit of measure for capacity (hours, units). */
  capacityUom: string;
  status: WorkCenterStatus;
  /** Planned maintenance days blocked (YYYY-MM-DD array). */
  blockedDates: string[];
  notes: string | null;
  createdById: string | null;
  createdByName: string | null;
  createdAt: string; updatedAt: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function list(clientId?: string) {
  if (clientId) {
    const { items } = await db.queryByGSI1(clientId, { entityType: "WorkCenter", limit: 500, reverse: true });
    return items as WorkCenter[];
  }
  return db.scanByType("WorkCenter", { limit: 2000 }) as Promise<WorkCenter[]>;
}

export async function get(id: string) {
  return db.getItem(`WORK_CENTER#${id}`) as Promise<WorkCenter | null>;
}

export async function create(
  data: Partial<WorkCenter> & { clientId: string },
) {
  const id = uuid();
  const now = db.nowISO();
  const status: WorkCenterStatus = data.status && ["active", "inactive"].includes(data.status)
    ? data.status
    : "active";
  const item: WorkCenter = {
    pk: `WORK_CENTER#${id}`,
    sk: `WORK_CENTER#${id}`,
    gsi1pk: `CLIENT#${data.clientId}`,
    gsi1sk: `WorkCenter#${now}`,
    gsi2pk: "WorkCenter",
    gsi2sk: `WorkCenter#${id}`,
    entityType: "WorkCenter",
    id,
    clientId: data.clientId,
    workCenterNumber: data.workCenterNumber || `ADV-${fyTag(db.todayDate())}-WC-`,
    code: data.code || `WC-${id.slice(0, 6).toUpperCase()}`,
    name: data.name || "",
    description: data.description || null,
    type: data.type || "machine",
    capacityPerDay: Number(data.capacityPerDay) || 8,
    efficiencyPercent: Math.min(100, Math.max(0, Number(data.efficiencyPercent) || 100)),
    costPerHour: Number(data.costPerHour) || 0,
    capacityUom: data.capacityUom || "hours",
    status,
    blockedDates: Array.isArray(data.blockedDates) ? data.blockedDates : [],
    notes: data.notes || null,
    createdById: data.createdById || null,
    createdByName: data.createdByName || null,
    createdAt: now,
    updatedAt: now,
  };
  await db.putItem(item);
  return item;
}

export async function update(id: string, updates: Partial<WorkCenter>) {
  const current = await get(id);
  if (!current) throw new Error("Work center not found");
  const patch: Record<string, any> = { updatedAt: db.nowISO() };
  const allowed = [
    "workCenterNumber", "code", "name", "description", "type", "capacityPerDay",
    "efficiencyPercent", "costPerHour", "capacityUom", "status", "blockedDates",
    "notes", "createdById", "createdByName",
  ];
  for (const k of allowed) {
    if ((updates as any)[k] !== undefined) patch[k] = (updates as any)[k];
  }
  return db.updateItem(`WORK_CENTER#${id}`, `WORK_CENTER#${id}`, patch);
}

export async function remove(id: string) {
  return db.deleteItem(`WORK_CENTER#${id}`);
}

/** Ensure a default work center number series exists (WC numbers are code-based,
 *  so we only generate a fallback when the caller didn't supply one). */
function nextWorkCenterNumber(clientId: string, date?: string | null) {
  return `ADV-${fyTag(date)}-WC-`;
}
