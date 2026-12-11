import { beforeEach, describe, expect, it, vi } from "vitest";
import * as db from "../../dynamodb.js";
import * as Tally from "../../models/tally.js";
import * as AmazonException from "../../models/marketplace-amazon-exception.js";
import * as AmazonSync from "../../models/marketplace-amazon-sync-status.js";
import * as AuditLog from "../../models/audit-log.js";
import * as CashFlowEngine from "../cash-flow-engine.js";
import {
  getCommandSummary,
  invalidateCommandSummaryCache,
} from "../command-summary.service.js";

describe("command-summary.service", () => {
  beforeEach(() => {
    invalidateCommandSummaryCache();
    vi.restoreAllMocks();
  });

  it("caps urgent actions to limit, computes companyName, and returns recentActivity", async () => {
    vi.spyOn(db, "scanByType").mockImplementation(async (entityType: string) => {
      if (entityType === "Invoice") {
        return [
          {
            id: "inv-1",
            status: "issued",
            amount: 10000,
            amountReceived: 0,
            dueDate: "2020-01-01",
          },
        ];
      }
      if (entityType === "WorkflowTask") {
        return Array.from({ length: 8 }, (_, idx) => ({
          id: `wt-${idx + 1}`,
          status: "open",
          docType: "sales_order",
          docId: `so-${idx + 1}`,
          docNumber: `SO-${1000 + idx}`,
          counterparty: "Apex Retail",
          docStatus: "checker_pending",
          stage: "checker_approval",
          ownerRole: "operations",
          requiredAction: "Approve",
          priority: idx === 0 ? "urgent" : "high",
          dueDate: "2026-12-09",
          amount: 5000,
          createdAt: "2026-12-08T00:00:00.000Z",
          linkedDocs: [],
        }));
      }
      return [];
    });

    vi.spyOn(db, "getItem").mockResolvedValue({
      id: "u-1",
      email: "priya@adventra.in",
      contactName: "Priya Sharma",
      companyName: "Whizunik Command Enterprises",
    });

    vi.spyOn(Tally, "getConfig").mockResolvedValue(null);
    vi.spyOn(Tally, "listBatchSummaries").mockResolvedValue([]);
    vi.spyOn(Tally, "listExportRecords").mockResolvedValue([]);
    vi.spyOn(AmazonException, "list").mockResolvedValue([]);
    vi.spyOn(AmazonSync, "list").mockResolvedValue([]);
    vi.spyOn(CashFlowEngine, "getSummary").mockResolvedValue({
      currentAvailableCash: 250000,
      cashStatus: "GREEN",
    } as any);
    vi.spyOn(AuditLog, "list").mockResolvedValue([
      {
        id: "aud-1",
        actorId: "u-1",
        actorEmail: "priya@adventra.in",
        action: "sales_order.approved",
        target: "so-1",
        detail: { docNumber: "SO-1000" },
        createdAt: "2026-12-09T09:30:00.000Z",
      },
      {
        id: "aud-2",
        actorId: "u-1",
        actorEmail: "priya@adventra.in",
        action: "auth.login",
        target: null,
        createdAt: "2026-12-09T09:00:00.000Z",
      },
    ]);

    const summary = await getCommandSummary({
      userId: "u-1",
      roles: ["factor_admin"],
      tallyClientId: "u-1",
      limit: 5,
    });

    expect(summary.companyName).toBe("Whizunik Command Enterprises");
    expect(summary.userGreetingName).toBe("Priya Sharma");
    expect(summary.actions).toHaveLength(5);
    expect(summary.totalOpenActions).toBe(8);
    expect(summary.actions[0].statusLabel).toBe("Awaiting approval");
    expect(summary.actions[0].deepLink).toBe("/app/sales-orders?soId=so-1");
    expect(summary.kpis.receivables.overdueTotal).toBe(10000);
    expect(summary.kpis.receivables.partial).toBe(false);
    expect(summary.recentActivity).toHaveLength(1);
    expect(summary.recentActivity[0].summary).toBe("Approved sales order (SO-1000)");
  });

  it("marks KPIs as partial when bounded reads throw DynamoReadLimitError", async () => {
    vi.spyOn(db, "scanByType").mockRejectedValue(
      new db.DynamoReadLimitError("Query", "Invoice", "cap reached"),
    );
    vi.spyOn(db, "getItem").mockResolvedValue(null);
    vi.spyOn(Tally, "getConfig").mockResolvedValue(null);
    vi.spyOn(Tally, "listBatchSummaries").mockResolvedValue([]);
    vi.spyOn(Tally, "listExportRecords").mockResolvedValue([]);
    vi.spyOn(AmazonException, "list").mockResolvedValue([]);
    vi.spyOn(AmazonSync, "list").mockResolvedValue([]);
    vi.spyOn(CashFlowEngine, "getSummary").mockResolvedValue(null as any);
    vi.spyOn(AuditLog, "list").mockResolvedValue([]);

    const summary = await getCommandSummary({
      userId: "u-1",
      roles: ["factor_admin"],
      tallyClientId: "u-1",
      limit: 5,
    });

    expect(summary.kpis.availableCash.partial).toBe(true);
    expect(summary.kpis.receivables.partial).toBe(true);
    expect(summary.kpis.payables.partial).toBe(true);
    expect(summary.kpis.salesPending.partial).toBe(true);
    expect(summary.kpis.inventory.partial).toBe(true);
  });
});
