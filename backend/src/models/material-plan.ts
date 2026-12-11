import { v4 as uuid } from "uuid";
import * as db from "../dynamodb.js";

export type MrpActionType = "buy" | "make" | "defer" | "expedite";

export interface MrpBucket {
  date: string;
  /** Gross requirements (forecast + sales order demand) for the bucket. */
  grossRequirements: number;
  /** Scheduled receipts (open PO/WO receipts) landing in the bucket. */
  scheduledReceipts: number;
  /** Projected available balance after the bucket. */
  projectedAvailable: number;
  /** Net requirement = max(0, grossReq − projectedAvailable). */
  netRequirement: number;
  /** Planned order release qty for this bucket. */
  plannedOrderRelease: number;
  /** Planned order receipt date (release + lead time). */
  plannedOrderReceipt: string | null;
}

export interface MrpRecommendedAction {
  type: MrpActionType;
  /** Component or finished-good product id. */
  productId: string;
  productSku: string | null;
  productName: string | null;
  /** Date the action should occur. */
  date: string;
  quantity: number;
  /** "purchase_order" | "work_order" | null. */
  sourceType: "purchase_order" | "work_order" | null;
  /** Link to an existing PO/WO if expediting. */
  sourceId: string | null;
  sourceNumber: string | null;
  reason: string;
}

export interface MaterialPlan {
  pk: string; sk: string; gsi1pk: string; gsi1sk: string; gsi2pk: string; gsi2sk: string;
  entityType: "MaterialPlan";
  id: string; clientId: string;
  /** Product this plan covers. */
  productId: string;
  productSku: string | null;
  productName: string | null;
  /** Date the plan was computed (snapshot date). */
  planDate: string;
  /** Planning horizon in days. */
  horizonDays: number;
  /** Current on-hand stock (confirmed live stock). */
  onHand: number;
  /** Lead time days used (from catalogue). */
  leadTimeDays: number;
  /** Safety stock days used (from catalogue). */
  safetyStockDays: number;
  /** Time-phased buckets (one per day in horizon). */
  buckets: MrpBucket[];
  /** Recommended actions derived from net requirements. */
  recommendedActions: MrpRecommendedAction[];
  /** Total net requirement across horizon. */
  totalNetRequirement: number;
  computedAt: string;
  computedBy: string | null;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function list(clientId?: string) {
  if (clientId) {
    const { items } = await db.queryByGSI1(clientId, { entityType: "MaterialPlan", limit: 500, reverse: true });
    return items as MaterialPlan[];
  }
  return db.scanByType("MaterialPlan", { limit: 2000 }) as Promise<MaterialPlan[]>;
}

export async function get(id: string) {
  return db.getItem(`MATERIAL_PLAN#${id}`) as Promise<MaterialPlan | null>;
}

export async function getLatestForProduct(clientId: string, productId: string): Promise<MaterialPlan | null> {
  const all = await list(clientId);
  const mine = (all as MaterialPlan[]).filter((p) => p.productId === productId);
  if (!mine.length) return null;
  return mine.sort((a, b) => String(b.planDate).localeCompare(String(a.planDate)))[0];
}

export async function create(
  data: Partial<MaterialPlan> & { clientId: string; productId: string },
) {
  const id = uuid();
  const now = db.nowISO();
  const item: MaterialPlan = {
    pk: `MATERIAL_PLAN#${id}`,
    sk: `MATERIAL_PLAN#${id}`,
    gsi1pk: `CLIENT#${data.clientId}`,
    gsi1sk: `MaterialPlan#${now}`,
    gsi2pk: "MaterialPlan",
    gsi2sk: `MaterialPlan#${id}`,
    entityType: "MaterialPlan",
    id,
    clientId: data.clientId,
    productId: data.productId,
    productSku: data.productSku || null,
    productName: data.productName || null,
    planDate: data.planDate || db.todayDate(),
    horizonDays: Number(data.horizonDays) || 90,
    onHand: Number(data.onHand) || 0,
    leadTimeDays: Number(data.leadTimeDays) || 30,
    safetyStockDays: Number(data.safetyStockDays) || 30,
    buckets: data.buckets || [],
    recommendedActions: data.recommendedActions || [],
    totalNetRequirement: round2(data.totalNetRequirement || 0),
    computedAt: now,
    computedBy: data.computedBy || null,
  };
  await db.putItem(item);
  return item;
}

export async function remove(id: string) {
  return db.deleteItem(`MATERIAL_PLAN#${id}`);
}

export async function removeOlderThan(clientId: string, beforeDate: string) {
  const all = await list(clientId);
  const targets = (all as MaterialPlan[]).filter((p) => p.planDate < beforeDate);
  for (const p of targets) {
    await db.deleteItem(`MATERIAL_PLAN#${p.id}`);
  }
  return targets.length;
}
