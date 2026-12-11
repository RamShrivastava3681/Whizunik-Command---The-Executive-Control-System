import * as Product from "../models/product.js";
import * as StockMovement from "../models/stock-movement.js";
import * as ForecastVariable from "../models/forecast-variable.js";
import * as GoodsPO from "../models/goods-purchase-order.js";
import * as GoodsSO from "../models/goods-sales-order.js";
import * as WorkOrder from "../models/work-order.js";
import * as Bom from "../models/bom.js";
import * as Routing from "../models/routing.js";
import * as MaterialPlan from "../models/material-plan.js";
import { mrpForProduct, consolidateActions, type MrpDemandSource, type MrpSupplySource } from "../lib/mrp-engine.js";

export type MrpRecomputeResult = {
  computedDate: string;
  clientId: string;
  count: number;
  plans: MaterialPlan.MaterialPlan[];
  failures: string[];
};

/** Gather demand sources for a product over the planning horizon. */
async function gatherDemand(
  clientId: string,
  productId: string,
  startDate: string,
  horizonDays: number,
): Promise<MrpDemandSource[]> {
  const demand: MrpDemandSource[] = [];

  // 1. Forecast demand: use persisted forecast's dailyForecast spread across
  //    each day of the horizon (simplified: daily rate per day).
  try {
    const latest = await ForecastVariable.getByProduct(clientId, productId);
    if (latest) {
      const f = JSON.parse(latest.forecastJson ?? "{}");
      const dailyRate = Number(f.dailyForecast) || 0;
      if (dailyRate > 0) {
        const d = new Date(startDate);
        for (let i = 0; i < horizonDays; i++) {
          const day = new Date(d);
          day.setDate(day.getDate() + i);
          demand.push({
            date: day.toISOString().slice(0, 10),
            qty: dailyRate,
            sourceType: "forecast",
            sourceId: latest.id,
            sourceNumber: null,
          });
        }
      }
    }
  } catch {
    /* forecast missing is not fatal — demand from orders only */
  }

  // 2. Open sales order lines for this product (qty not yet dispatched).
  try {
    const sos = await GoodsSO.list(clientId);
    for (const so of sos) {
      if (so.status === "cancelled") continue;
      for (const line of so.lines ?? []) {
        if (line.productId !== productId) continue;
        const pending = Math.max(0, Number(line.orderedQty) - Number(line.dispatchedQty || 0));
        if (pending <= 0) continue;
        const needDate = so.expectedDeliveryDate || so.orderDate || startDate;
        demand.push({
          date: String(needDate).slice(0, 10),
          qty: pending,
          sourceType: "sales_order",
          sourceId: so.id,
          sourceNumber: so.soNumber,
        });
      }
    }
  } catch {
    /* non-fatal */
  }

  return demand;
}

/** Gather supply sources for a product over the planning horizon. */
async function gatherSupply(
  clientId: string,
  productId: string,
  startDate: string,
  horizonDays: number,
): Promise<MrpSupplySource[]> {
  const supply: MrpSupplySource[] = [];
  const horizonEnd = new Date(startDate);
  horizonEnd.setDate(horizonEnd.getDate() + horizonDays);

  // 1. Open purchase orders (expected delivery, qty − receivedQty).
  try {
    const pos = await GoodsPO.list(clientId);
    for (const po of pos) {
      if (po.status === "cancelled") continue;
      for (const line of po.lines ?? []) {
        if (line.productId !== productId) continue;
        const pending = Math.max(0, Number(line.orderedQty) - Number(line.receivedQty || 0));
        if (pending <= 0) continue;
        const date = po.expectedDeliveryDate || po.poDate || startDate;
        supply.push({
          date: String(date).slice(0, 10),
          qty: pending,
          sourceType: "purchase_order",
          sourceId: po.id,
          sourceNumber: po.poNumber,
        });
      }
    }
  } catch {
    /* non-fatal */
  }

  // 2. Open work orders producing this product (planned end date, qty − producedQty).
  try {
    const wos = await WorkOrder.list(clientId);
    for (const wo of wos) {
      if (wo.status === "cancelled" || wo.status === "completed") continue;
      if (wo.productId !== productId) continue;
      const pending = Math.max(0, Number(wo.quantity) - Number(wo.producedQty || 0));
      if (pending <= 0) continue;
      const date = wo.plannedEndDate || startDate;
      supply.push({
        date: String(date).slice(0, 10),
        qty: pending,
        sourceType: "work_order",
        sourceId: wo.id,
        sourceNumber: wo.woNumber,
      });
    }
  } catch {
    /* non-fatal */
  }

  return supply;
}

/** Live confirmed stock for a product. */
async function getOnHand(clientId: string, productId: string): Promise<number> {
  try {
    const all = await StockMovement.list(clientId);
    return all
      .filter((m) => m.productId === productId && m.status === "confirmed")
      .reduce((sum, m) => sum + (m.direction === "in" ? Number(m.quantity) : -Number(m.quantity)), 0);
  } catch {
    return 0;
  }
}

export async function recomputeAll(clientId: string): Promise<MrpRecomputeResult> {
  const computedDate = new Date().toISOString().slice(0, 10);
  const startDate = computedDate;
  const horizonDays = 90;

  const [products, boms, routings] = await Promise.all([
    Product.list(clientId),
    Bom.list(clientId),
    Routing.list(clientId),
  ]);
  const activeProducts = (products as Product.Product[]).filter((p) => p.status === "active");
  const bomByProduct = new Map((boms as Bom.Bom[]).filter((b) => b.status === "active").map((b) => [b.productId, b]));
  const routingByProduct = new Map((routings as Routing.Routing[]).filter((r) => r.status === "active").map((r) => [r.productId, r]));

  const plans: MaterialPlan.MaterialPlan[] = [];
  const failures: string[] = [];

  for (const p of activeProducts) {
    const productId = p.id;
    try {
      const onHand = await getOnHand(clientId, productId);
      const [demand, supply] = await Promise.all([
        gatherDemand(clientId, productId, startDate, horizonDays),
        gatherSupply(clientId, productId, startDate, horizonDays),
      ]);

      const result = mrpForProduct({
        productId,
        productSku: p.sku ?? null,
        productName: p.name ?? null,
        onHand,
        options: {
          horizonDays,
          leadTimeDays: p.leadTimeDays ?? 30,
          safetyStockDays: p.safetyStockDays ?? 30,
          startDate,
        },
        demand,
        supply,
      });

      // Tag buy vs make based on BOM / routing existence.
      const actions = consolidateActions([result], {
        isPurchased: (pid) => pid !== productId ? false : !bomByProduct.has(pid),
        isMake: (pid) => bomByProduct.has(pid) && routingByProduct.has(pid),
      });
      result.recommendedActions = actions;

      const plan = await MaterialPlan.create({
        clientId,
        productId,
        productSku: p.sku ?? null,
        productName: p.name ?? null,
        planDate: startDate,
        horizonDays,
        leadTimeDays: p.leadTimeDays ?? 30,
        safetyStockDays: p.safetyStockDays ?? 30,
        buckets: result.buckets,
        recommendedActions: result.recommendedActions,
        totalNetRequirement: result.totalNetRequirement,
        computedBy: "system",
      });
      plans.push(plan);
    } catch (err: any) {
      failures.push(`${p.sku ?? productId}: ${err?.message ?? err}`);
    }
  }

  return { computedDate, clientId, count: plans.length, plans, failures };
}
