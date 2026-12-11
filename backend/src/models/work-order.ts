import { v4 as uuid } from "uuid";
import * as db from "../dynamodb.js";
import { fyTag, nextInSeries } from "../lib/doc-series.js";

export type WorkOrderStatus =
  | "planned"
  | "released"
  | "in_production"
  | "completed"
  | "cancelled"
  | "on_hold";

export type WorkOrderSource = "manual" | "sales_order" | "mrp";

export interface WorkOrderComponentIssue {
  componentProductId: string | null;
  componentSku: string | null;
  componentName: string;
  unitOfMeasure: string;
  /** Quantity required per BOM (times WO qty). */
  requiredQty: number;
  /** Quantity already issued to production. */
  issuedQty: number;
  /** Quantity returned / not consumed. */
  returnedQty: number;
  /** Net consumed = issued − returned. */
  consumedQty: number;
  /** Stock movement id for the issue (if confirmed). */
  stockMovementId: string | null;
  notes: string | null;
}

export interface WorkOrderOperationRecord {
  operationId: string;
  operationNo: number;
  operationName: string;
  workCenterId: string | null;
  workCenterName: string | null;
  status: "pending" | "in_progress" | "completed" | "skipped";
  /** Planned quantity for this operation. */
  plannedQty: number;
  /** Quantity completed at this operation. */
  completedQty: number;
  /** Quantity scrapped at this operation. */
  scrappedQty: number;
  /** Labour minutes actually spent. */
  laborMinutes: number;
  startDate: string | null;
  endDate: string | null;
  notes: string | null;
}

export interface WorkOrder {
  pk: string; sk: string; gsi1pk: string; gsi1sk: string; gsi2pk: string; gsi2sk: string;
  entityType: "WorkOrder";
  id: string; clientId: string;
  /** Auto-generated (WO-XXXXXXXX / ADV-<FY>-WO-<NNN>). */
  woNumber: string;
  /** Finished-good product to produce. */
  productId: string;
  productSku: string | null;
  productName: string | null;
  /** Quantity to produce. */
  quantity: number;
  unitOfMeasure: string;
  source: WorkOrderSource;
  /** Linked sales order (when source = sales_order). */
  linkedSalesOrderId: string | null;
  linkedSalesOrderNumber: string | null;
  /** Linked BOM + version used. */
  bomId: string | null;
  bomNumber: string | null;
  bomVersion: string | null;
  /** Linked routing + version used. */
  routingId: string | null;
  routingNumber: string | null;
  routingVersion: string | null;
  warehouse: string | null;
  plannedStartDate: string | null;
  plannedEndDate: string | null;
  actualStartDate: string | null;
  actualEndDate: string | null;
  status: WorkOrderStatus;
  priority: "low" | "normal" | "high" | "urgent";
  /** Quantity finished-good completed and received to stock. */
  producedQty: number;
  /** Quantity scrapped during production. */
  scrappedQty: number;
  /** Component issue records. */
  components: WorkOrderComponentIssue[];
  /** Operation execution records. */
  operations: WorkOrderOperationRecord[];
  /** Total estimated cost (material + labour + overhead). */
  estimatedCost: number;
  /** Total actual cost incurred. */
  actualCost: number;
  notes: string | null;
  createdById: string | null;
  createdByName: string | null;
  createdAt: string; updatedAt: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function normalizeComponents(comps: WorkOrderComponentIssue[]): WorkOrderComponentIssue[] {
  return (comps ?? []).map((c, i) => ({
    componentProductId: c.componentProductId || null,
    componentSku: c.componentSku ?? null,
    componentName: c.componentName || "",
    unitOfMeasure: c.unitOfMeasure || "unit",
    requiredQty: Number(c.requiredQty) || 0,
    issuedQty: Number(c.issuedQty) || 0,
    returnedQty: Number(c.returnedQty) || 0,
    consumedQty: Math.max(0, Number(c.issuedQty) - Number(c.returnedQty)),
    stockMovementId: c.stockMovementId || null,
    notes: c.notes || null,
  }));
}

function normalizeOperations(ops: WorkOrderOperationRecord[]): WorkOrderOperationRecord[] {
  return (ops ?? []).map((o, i) => ({
    operationId: o.operationId || `OP${i + 1}`,
    operationNo: o.operationNo ?? (i + 1) * 10,
    operationName: o.operationName || `Operation ${i + 1}`,
    workCenterId: o.workCenterId || null,
    workCenterName: o.workCenterName || null,
    status: o.status || "pending",
    plannedQty: Number(o.plannedQty) || 0,
    completedQty: Number(o.completedQty) || 0,
    scrappedQty: Number(o.scrappedQty) || 0,
    laborMinutes: Number(o.laborMinutes) || 0,
    startDate: o.startDate || null,
    endDate: o.endDate || null,
    notes: o.notes || null,
  })).sort((a, b) => a.operationNo - b.operationNo);
}

function computeWorkOrderTotals(
  comps: WorkOrderComponentIssue[],
  ops: WorkOrderOperationRecord[],
): { estimatedCost: number; actualCost: number } {
  const estimatedCost = round2(
    comps.reduce((s, c) => s + c.requiredQty, 0) +
    ops.reduce((s, o) => s + o.laborMinutes, 0),
  );
  const actualCost = round2(
    comps.reduce((s, c) => s + c.consumedQty, 0) +
    ops.reduce((s, o) => s + o.laborMinutes, 0),
  );
  return { estimatedCost, actualCost };
}

export async function nextWoNumber(clientId: string, date?: string | null): Promise<string> {
  const prefix = `ADV-${fyTag(date)}-WO-`;
  const orders = await list(clientId);
  return nextInSeries(prefix, (orders as WorkOrder[]).map((o) => o.woNumber));
}

export async function list(clientId?: string) {
  if (clientId) {
    const { items } = await db.queryByGSI1(clientId, { entityType: "WorkOrder", limit: 500, reverse: true });
    return items as WorkOrder[];
  }
  return db.scanByType("WorkOrder", { limit: 2000 }) as Promise<WorkOrder[]>;
}

export async function get(id: string) {
  return db.getItem(`WORK_ORDER#${id}`) as Promise<WorkOrder | null>;
}

export async function create(
  data: Partial<WorkOrder> & { clientId: string; productId: string },
) {
  const id = uuid();
  const now = db.nowISO();
  const components = normalizeComponents((data.components ?? []) as WorkOrderComponentIssue[]);
  const operations = normalizeOperations((data.operations ?? []) as WorkOrderOperationRecord[]);
  const totals = computeWorkOrderTotals(components, operations);
  const status: WorkOrderStatus = data.status && [
    "planned", "released", "in_production", "completed", "cancelled", "on_hold",
  ].includes(data.status) ? data.status : "planned";
  const item: WorkOrder = {
    pk: `WORK_ORDER#${id}`,
    sk: `WORK_ORDER#${id}`,
    gsi1pk: `CLIENT#${data.clientId}`,
    gsi1sk: `WorkOrder#${now}`,
    gsi2pk: "WorkOrder",
    gsi2sk: `WorkOrder#${id}`,
    entityType: "WorkOrder",
    id,
    clientId: data.clientId,
    woNumber: data.woNumber || (await nextWoNumber(data.clientId, data.plannedStartDate || null)),
    productId: data.productId,
    productSku: data.productSku || null,
    productName: data.productName || null,
    quantity: Number(data.quantity) || 0,
    unitOfMeasure: data.unitOfMeasure || "unit",
    source: data.source || "manual",
    linkedSalesOrderId: data.linkedSalesOrderId || null,
    linkedSalesOrderNumber: data.linkedSalesOrderNumber || null,
    bomId: data.bomId || null,
    bomNumber: data.bomNumber || null,
    bomVersion: data.bomVersion || null,
    routingId: data.routingId || null,
    routingNumber: data.routingNumber || null,
    routingVersion: data.routingVersion || null,
    warehouse: data.warehouse || null,
    plannedStartDate: data.plannedStartDate || null,
    plannedEndDate: data.plannedEndDate || null,
    actualStartDate: data.actualStartDate || null,
    actualEndDate: data.actualEndDate || null,
    status,
    priority: data.priority || "normal",
    producedQty: Number(data.producedQty) || 0,
    scrappedQty: Number(data.scrappedQty) || 0,
    components,
    operations,
    ...totals,
    notes: data.notes || null,
    createdById: data.createdById || null,
    createdByName: data.createdByName || null,
    createdAt: now,
    updatedAt: now,
  };
  await db.putItem(item);
  return item;
}

export async function update(id: string, updates: Partial<WorkOrder>) {
  const current = await get(id);
  if (!current) throw new Error("Work order not found");
  const patch: Record<string, any> = { updatedAt: db.nowISO() };
  const allowed = [
    "woNumber", "productId", "productSku", "productName", "quantity", "unitOfMeasure",
    "source", "linkedSalesOrderId", "linkedSalesOrderNumber", "bomId", "bomNumber",
    "bomVersion", "routingId", "routingNumber", "routingVersion", "warehouse",
    "plannedStartDate", "plannedEndDate", "actualStartDate", "actualEndDate", "status",
    "priority", "producedQty", "scrappedQty", "components", "operations",
    "estimatedCost", "actualCost", "notes", "createdById", "createdByName",
  ];
  for (const k of allowed) {
    if ((updates as any)[k] !== undefined) patch[k] = (updates as any)[k];
  }
  if (updates.components !== undefined) {
    patch.components = normalizeComponents(updates.components as WorkOrderComponentIssue[]);
  }
  if (updates.operations !== undefined) {
    patch.operations = normalizeOperations(updates.operations as WorkOrderOperationRecord[]);
  }
  if (updates.components !== undefined || updates.operations !== undefined) {
    Object.assign(patch, computeWorkOrderTotals(patch.components ?? current.components, patch.operations ?? current.operations));
  }
  return db.updateItem(`WORK_ORDER#${id}`, `WORK_ORDER#${id}`, patch);
}

export async function remove(id: string) {
  return db.deleteItem(`WORK_ORDER#${id}`);
}

/** Release a planned work order (atomic status flip). */
export async function release(id: string, releasedBy: string) {
  return db.updateItemIf(
    `WORK_ORDER#${id}`,
    `WORK_ORDER#${id}`,
    {
      status: "released",
      updatedAt: db.nowISO(),
    },
    "#status = :planned",
    { ":planned": "planned" },
    true,
    { "#status": "status" },
  ) as Promise<WorkOrder | null>;
}

/** Start production (atomic flip released → in_production). */
export async function start(id: string, startedBy: string) {
  return db.updateItemIf(
    `WORK_ORDER#${id}`,
    `WORK_ORDER#${id}`,
    {
      status: "in_production",
      actualStartDate: db.todayDate(),
      updatedAt: db.nowISO(),
    },
    "#status IN (:released, :in_production)",
    { ":released": "released", ":in_production": "in_production" },
    true,
    { "#status": "status" },
  ) as Promise<WorkOrder | null>;
}

/** Mark completed (atomic flip in_production → completed). */
export async function complete(id: string, completedBy: string) {
  return db.updateItemIf(
    `WORK_ORDER#${id}`,
    `WORK_ORDER#${id}`,
    {
      status: "completed",
      actualEndDate: db.todayDate(),
      updatedAt: db.nowISO(),
    },
    "#status = :in_production",
    { ":in_production": "in_production" },
    true,
    { "#status": "status" },
  ) as Promise<WorkOrder | null>;
}

/** Cancel (atomic flip, not completed). */
export async function cancel(id: string, cancelledBy: string) {
  return db.updateItemIf(
    `WORK_ORDER#${id}`,
    `WORK_ORDER#${id}`,
    {
      status: "cancelled",
      updatedAt: db.nowISO(),
    },
    "#status <> :completed AND #status <> :cancelled",
    { ":completed": "completed", ":cancelled": "cancelled" },
    true,
    { "#status": "status" },
  ) as Promise<WorkOrder | null>;
}
