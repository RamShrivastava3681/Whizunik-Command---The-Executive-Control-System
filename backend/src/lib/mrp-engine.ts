/**
 * Material Requirements Planning (MRP) engine.
 *
 * Pure, deterministic calculation shared conceptually between server (authoritative
 * snapshots) and could be mirrored on the client for instant previews. Given:
 *   - on-hand stock
 *   - lead time days & safety stock days
 *   - gross requirements by date (demand: forecast + sales orders)
 *   - scheduled receipts by date (supply: open POs + WOs producing this item)
 * it produces time-phased buckets (projected available balance, net requirement,
 * planned order release/receipt) and recommended actions (buy / make / defer).
 *
 * Lot-for-lot ordering: each net requirement generates a planned order of exactly
 * the net qty, released `leadTimeDays` before the need date so it arrives on time.
 */

export type MrpBucketInput = {
  date: string; // 'YYYY-MM-DD'
  grossRequirements: number;
  scheduledReceipts: number;
};

export type MrpDemandSource = {
  date: string;
  qty: number;
  sourceType: "sales_order" | "forecast" | "work_order";
  sourceId: string | null;
  sourceNumber: string | null;
};

export type MrpSupplySource = {
  date: string;
  qty: number;
  sourceType: "purchase_order" | "work_order";
  sourceId: string | null;
  sourceNumber: string | null;
};

export type MrpOptions = {
  horizonDays: number;
  leadTimeDays: number;
  safetyStockDays: number;
  startDate: string; // 'YYYY-MM-DD' inclusive
};

export interface MrpBucket {
  date: string;
  /** Gross requirements (forecast + sales order demand) for the bucket. */
  grossRequirements: number;
  /** Scheduled receipts (open PO/WO receipts) landing in the bucket. */
  scheduledReceipts: number;
  /** Projected available balance after the bucket. */
  projectedAvailable: number;
  /** Net requirement = max(0, safetyStock − projectedAvailable). */
  netRequirement: number;
  /** Planned order release qty for this bucket. */
  plannedOrderRelease: number;
  /** Planned order receipt date (release + lead time). */
  plannedOrderReceipt: string | null;
  /** Internal: the release date for this bucket's planned order. */
  _releaseDate?: string;
}

export interface MrpCalcResult {
  productId: string;
  productSku: string | null;
  productName: string | null;
  planDate: string;
  horizonDays: number;
  leadTimeDays: number;
  safetyStockDays: number;
  onHand: number;
  buckets: MrpBucket[];
  recommendedActions: MrpRecommendedAction[];
  totalNetRequirement: number;
}

export type MrpRecommendedAction = {
  type: "buy" | "make" | "defer";
  productId: string;
  productSku: string | null;
  productName: string | null;
  date: string;
  quantity: number;
  sourceType: "purchase_order" | "work_order" | null;
  sourceId: string | null;
  sourceNumber: string | null;
  reason: string;
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function aggByDate(entries: Array<{ date: string; qty: number }>): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of entries) {
    const d = String(e.date).slice(0, 10);
    m.set(d, (m.get(d) || 0) + Number(e.qty) || 0);
  }
  return m;
}

/**
 * Run single-item MRP over a date horizon.
 */
export function mrpForProduct(params: {
  productId: string;
  productSku: string | null;
  productName: string | null;
  onHand: number;
  options: MrpOptions;
  demand: MrpDemandSource[];
  supply: MrpSupplySource[];
}): MrpCalcResult {
  const { productId, productSku, productName, onHand, options, demand, supply } = params;
  const horizon = Math.max(1, Math.floor(Number(options.horizonDays)));
  const leadTime = Math.max(0, Math.floor(Number(options.leadTimeDays)));
  const safetyStock = Math.max(0, Math.floor(Number(options.safetyStockDays)));
  const startDate = options.startDate;

  const demandByDate = aggByDate(demand);
  const supplyByDate = aggByDate(supply);

  const buckets: MrpBucket[] = [];
  let projectedAvailable = Number(onHand) || 0;

  for (let i = 0; i < horizon; i++) {
    const date = addDays(startDate, i);
    const grossReq = Number(demandByDate.get(date) || 0);
    const schedRec = Number(supplyByDate.get(date) || 0);

    // Projected available = prior on-hand + scheduled receipts − gross requirements.
    projectedAvailable = projectedAvailable + schedRec - grossReq;

    // Net requirement: how much must be brought in to keep projected available
    // from breaching safety stock (i.e. cover demand down to safety stock level).
    const netRequirement = Math.max(0, safetyStock - projectedAvailable);

    let plannedOrderRelease = 0;
    let plannedOrderReceipt: string | null = null;
    if (netRequirement > 0) {
      plannedOrderRelease = round2(netRequirement);
      // Release date = need date − lead time; receipt = need date.
      plannedOrderReceipt = date;
      buckets.push({
        date,
        grossRequirements: round2(grossReq),
        scheduledReceipts: round2(schedRec),
        projectedAvailable: round2(projectedAvailable),
        netRequirement: round2(netRequirement),
        plannedOrderRelease: round2(plannedOrderRelease),
        plannedOrderReceipt,
        _releaseDate: addDays(date, -leadTime),
      });
      // When we order, the receipt arrives on the need date, boosting projected
      // available from that point forward.
      projectedAvailable += plannedOrderRelease;
    } else {
      buckets.push({
        date,
        grossRequirements: round2(grossReq),
        scheduledReceipts: round2(schedRec),
        projectedAvailable: round2(projectedAvailable),
        netRequirement: 0,
        plannedOrderRelease: 0,
        plannedOrderReceipt: null,
      });
    }
  }

  // Build recommended actions from buckets that carry a release.
  const recommendedActions: MrpRecommendedAction[] = [];
  for (const b of buckets) {
    if (b.plannedOrderRelease > 0) {
      recommendedActions.push({
        type: "make", // default; callers override to "buy" for purchased items
        productId,
        productSku,
        productName,
        date: b._releaseDate ?? b.date,
        quantity: b.plannedOrderRelease,
        sourceType: null,
        sourceId: null,
        sourceNumber: null,
        reason: `Net requirement of ${b.netRequirement} on ${b.date} (lead time ${leadTime}d)`,
      });
    }
  }

  const totalNetRequirement = round2(
    buckets.reduce((s, b) => s + b.netRequirement, 0),
  );

  return {
    productId,
    productSku,
    productName,
    planDate: startDate,
    horizonDays: horizon,
    leadTimeDays: leadTime,
    safetyStockDays: safetyStock,
    onHand: round2(onHand),
    buckets,
    recommendedActions,
    totalNetRequirement,
  };
}

/**
 * Merge per-product MRP results into a consolidated action list across many
 * products, tagging each action as buy (purchased component) or make (finished
 * good with BOM/routing) based on whether the product has a BOM.
 */
export function consolidateActions(
  results: MrpCalcResult[],
  opts: { isPurchased: (productId: string) => boolean; isMake: (productId: string) => boolean },
): MrpRecommendedAction[] {
  const actions: MrpRecommendedAction[] = [];
  for (const r of results) {
    for (const a of r.recommendedActions) {
      const isMake = opts.isMake(r.productId);
      const isPurchased = opts.isPurchased(r.productId);
      actions.push({
        ...a,
        type: isMake ? "make" : isPurchased ? "buy" : "make",
        sourceType: isMake ? "work_order" : isPurchased ? "purchase_order" : null,
        reason: `${isMake ? "Manufacture" : isPurchased ? "Purchase" : "Procure"} ${a.quantity} ${
          r.productSku ?? r.productId
        } by ${a.date} — ${a.reason}`,
      });
    }
  }
  // Sort by date ascending.
  actions.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  return actions;
}
