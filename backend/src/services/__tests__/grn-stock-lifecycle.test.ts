/**
 * GRN confirm → stock-in → PO received-qty fold lifecycle.
 *
 * Verifies the race-safe stock path:
 *   - GRN flipToConfirmed is idempotent (updateItemIf status='draft' guard)
 *   - confirming flips draft→confirmed; double-confirm returns null
 *   - recording receipt folds acceptedQty into PO line receivedQty and derives
 *     fully_received / partially_received
 *   - revoking receipt subtracts qty and falls back to the PO manual status
 *
 * Uses an in-memory DynamoDB mock so no AWS is needed.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const store = new Map<string, any>();
const key = (pk: string, sk: string) => `${pk}::${sk}`;

vi.mock("../../dynamodb.js", () => ({
  putItem: vi.fn(async (item: any) => {
    store.set(key(item.pk, item.sk), { ...item });
    return item;
  }),
  getItem: vi.fn(async (pk: string, sk?: string) => store.get(key(pk, sk ?? pk)) ?? null),
  updateItem: vi.fn(async (pk: string, sk: string, patch: any) => {
    const current = store.get(key(pk, sk)) ?? { pk, sk };
    const next = { ...current, ...patch };
    store.set(key(pk, sk), next);
    return next;
  }),
  updateItemIf: vi.fn(async (pk: string, sk: string, patch: any, condition: any, values: any, names: any) => {
    const current = store.get(key(pk, sk)) ?? { pk, sk };
    let ok = true;
    if (condition) {
      const cond = String(condition);
      const statusField = names && names["#status"] ? names["#status"] : "status";
      const lhs = current[statusField];
      const draftVal = values && values[":draft"];
      const cancelledVal = values && values[":cancelled"];
      if (cond.includes("= :draft")) ok = lhs === draftVal;
      else if (cond.includes("<> :cancelled")) ok = lhs !== cancelledVal;
    }
    if (!ok) return null;
    const next = { ...current, ...patch };
    store.set(key(pk, sk), next);
    return next;
  }),
  deleteItem: vi.fn(async (pk: string, sk: string) => {
    store.delete(key(pk, sk));
  }),
  queryByGSI1: vi.fn(async (_clientId: string, opts: any) => ({
    items: [...store.values()].filter((i) => i.entityType === opts.entityType),
  })),
  scanByType: vi.fn(async (type: string) => [...store.values()].filter((i) => i.entityType === type)),
  nowISO: vi.fn(() => "2026-10-27T10:00:00.000Z"),
  todayDate: vi.fn(() => "2026-10-27"),
}));

import * as GoodsPO from "../../models/goods-purchase-order.js";
import * as GoodsReceipt from "../../models/goods-receipt.js";

const clientId = "client-1";
const productId = "prod-shoes";
const sku = "SHOE-001";

function makePO(overrides: Record<string, any> = {}) {
  return GoodsPO.create({
    clientId,
    supplierId: "supplier-1",
    supplierName: "Acme Supplies",
    warehouse: "Central",
    lines: [
      {
        productId,
        sku,
        name: "Running Shoe",
        unit: "pair",
        orderedQty: 10,
        unitPrice: 2000,
        gstRate: 18,
        receivedQty: 0,
      },
    ],
    ...overrides,
  } as any);
}

function makeGRN(poId: string, overrides: Record<string, any> = {}) {
  return GoodsReceipt.create({
    clientId,
    goodsPurchaseOrderId: poId,
    poNumber: "PO-0001",
    supplierId: "supplier-1",
    supplierName: "Acme Supplies",
    warehouse: "Central",
    lines: [
      {
        productId,
        sku,
        name: "Running Shoe",
        unit: "pair",
        orderedQty: 10,
        receivedQty: 10,
        acceptedQty: 10,
        rejectedQty: 0,
        unitCost: 2000,
        gstRate: 18,
        lineValue: 20000,
      },
    ],
    ...overrides,
  } as any);
}

beforeEach(() => store.clear());

describe("GRN lifecycle", () => {
  it("flipToConfirmed flips draft→confirmed; second confirm returns null (idempotent)", async () => {
    const grn = await makeGRN("po-1");
    expect(grn.status).toBe("draft");
    expect(grn.stockCredited).toBe(false);

    const first = await GoodsReceipt.flipToConfirmed(grn.id, "user-1");
    expect(first).not.toBeNull();
    expect(first!.status).toBe("confirmed");
    expect(first!.stockCredited).toBe(true);

    const second = await GoodsReceipt.flipToConfirmed(grn.id, "user-2");
    expect(second).toBeNull();

    const fresh = await GoodsReceipt.get(grn.id);
    expect(fresh!.status).toBe("confirmed");
    expect(fresh!.stockCredited).toBe(true);
  });

  it("flipToConfirmed is a no-op on an already-cancelled GRN", async () => {
    const grn = await makeGRN("po-1", { status: "cancelled" });
    const result = await GoodsReceipt.flipToConfirmed(grn.id, "user-1");
    expect(result).toBeNull();
  });

  it("recordReceipt folds acceptedQty into PO and derives fully_received", async () => {
    const po = await makePO({ status: "sent", manualStatus: "sent" });

    const updated = await GoodsPO.recordReceipt(po.id, [{ productId, receivedQty: 10 }]);
    expect(updated!.status).toBe("fully_received");

    const fresh = await GoodsPO.get(po.id);
    const line = fresh!.lines.find((l: any) => l.productId === productId);
    expect(line!.receivedQty).toBe(10);
  });

  it("recordReceipt derives partially_received when only some qty received", async () => {
    const po = await makePO({ status: "sent", manualStatus: "sent" });

    const updated = await GoodsPO.recordReceipt(po.id, [{ productId, receivedQty: 4 }]);
    expect(updated!.status).toBe("partially_received");
  });

  it("revokeReceipt subtracts qty and falls back to manual status", async () => {
    const po = await makePO({ status: "sent", manualStatus: "sent" });
    await GoodsPO.recordReceipt(po.id, [{ productId, receivedQty: 10 }]);

    const updated = await GoodsPO.revokeReceipt(po.id, [{ productId, receivedQty: 10 }]);
    expect(updated!.status).toBe("sent"); // falls back to manualStatus

    const fresh = await GoodsPO.get(po.id);
    const line = fresh!.lines.find((l: any) => l.productId === productId);
    expect(line!.receivedQty).toBe(0);
  });
});
