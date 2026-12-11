/**
 * Command Centre summary service (WH-TECH-05).
 *
 * One bounded, read-only aggregation for the dashboard. It never returns full
 * entity tables: it returns KPI totals/counts plus a small, ordered list of
 * next actions. Detail data remains on the existing workbench endpoints.
 *
 * All reads are capped. When a cap is reached the affected section is marked
 * `partial: true` and the UI displays "Not available" rather than a guessed
 * number (as required by the brief).
 */
import * as db from "../dynamodb.js";
import { config } from "../config.js";
import * as Invoice from "../models/invoice.js";
import * as PurchaseInvoice from "../models/purchase-invoice.js";
import * as WorkflowTask from "../models/workflow-task.js";
import * as Tally from "../models/tally.js";
import * as AmazonException from "../models/marketplace-amazon-exception.js";
import * as AmazonSync from "../models/marketplace-amazon-sync-status.js";
import * as AuditLog from "../models/audit-log.js";
import * as CashFlowEngine from "./cash-flow-engine.js";

export type CommandArea =
  | "Sales"
  | "Procurement"
  | "Warehouse"
  | "Finance"
  | "Tally"
  | "Marketplace";

export type CommandPriority = "Critical" | "High" | "Medium" | "Normal";

export interface CommandAction {
  id: string;
  area: CommandArea;
  documentType: string;
  documentId: string;
  stage: string | null;
  documentNumber: string | null;
  counterparty: string | null;
  status: string | null;
  statusLabel: string;
  owner: string;
  nextAction: string;
  dueDate: string | null;
  priority: CommandPriority;
  ageDays: number;
  deepLink: string;
  linkedDocs: Array<{ type: string; id: string; number: string | null }>;
}

export interface RecentActivityItem {
  id: string;
  timestamp: string;
  actor: string;
  summary: string;
  area: CommandArea;
  deepLink: string | null;
}

export interface CommandSummary {
  asOf: string;
  companyName: string | null;
  userGreetingName: string | null;
  role: string;
  visibleAreas: CommandArea[];
  health: { status: "Healthy" | "Attention" | "Critical"; reasons: string[] };
  lastRefresh: Record<string, string | null>;
  kpis: {
    availableCash: { value: number; partial: boolean };
    receivables: {
      total: number;
      count: number;
      overdueTotal: number;
      overdueCount: number;
      partial: boolean;
    };
    payables: {
      total: number;
      count: number;
      overdueTotal: number;
      overdueCount: number;
      partial: boolean;
    };
    salesPending: { count: number; value: number; partial: boolean };
    purchasePending: { count: number; partial: boolean };
    inventory: { outOfStock: number; lowStock: number; skuCount: number; partial: boolean };
    tally: { awaitingExport: number; needsReview: number; failed: number; partial: boolean };
    irn: { pending: number; partial: boolean };
    ewayBill: { pending: number; partial: boolean };
    marketplace: { openExceptions: number; critical: number; partial: boolean };
  };
  actions: CommandAction[];
  actionCounts: Record<CommandArea, number>;
  totalOpenActions: number;
  recentActivity: RecentActivityItem[];
}

const WF_LABELS: Record<string, string> = {
  sales_order: "Sales Order",
  sales_invoice: "Sales Invoice",
  proforma: "Proforma",
  purchase_order: "Purchase Order",
  purchase_invoice: "Purchase Invoice",
  payment: "Payment",
  grn: "GRN",
  dispatch: "Dispatch",
};

const PERSONA: Record<string, { role: string; areas: CommandArea[] }> = {
  sales_rep: { role: "sales", areas: ["Sales"] },
  operations: { role: "operations", areas: ["Warehouse", "Procurement"] },
  treasury: { role: "finance", areas: ["Finance", "Tally", "Marketplace"] },
  checker: { role: "checker", areas: ["Sales", "Procurement", "Warehouse", "Finance"] },
  factor_admin: {
    role: "administrator",
    areas: ["Sales", "Procurement", "Warehouse", "Finance", "Tally", "Marketplace"],
  },
  super_admin: {
    role: "administrator",
    areas: ["Sales", "Procurement", "Warehouse", "Finance", "Tally", "Marketplace"],
  },
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function todayYMD(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysAgo(date: string | null | undefined): number {
  if (!date) return 0;
  const t = Date.parse(String(date).slice(0, 10));
  if (Number.isNaN(t)) return 0;
  return Math.max(0, Math.floor((Date.now() - t) / 86_400_000));
}

function priorityOf(p: string | null | undefined): CommandPriority {
  const v = String(p ?? "").toLowerCase();
  if (v === "urgent" || v === "critical") return "Critical";
  if (v === "high") return "High";
  if (v === "low") return "Normal";
  return "Medium";
}

const PRIORITY_RANK: Record<CommandPriority, number> = {
  Critical: 0,
  High: 1,
  Medium: 2,
  Normal: 3,
};

/** Map a workflow task to its operational area. */
export function areaForTask(task: {
  docType?: string | null;
  doc_type?: string | null;
  stage?: string | null;
  requiredAction?: string | null;
  required_action?: string | null;
}): CommandArea {
  const stage = String(task.stage ?? "").toLowerCase();
  const action = String(task.requiredAction ?? task.required_action ?? "").toLowerCase();
  if (/irn|eway|ewb|tally/.test(stage) || /irn|eway|ewb|tally/.test(action)) return "Tally";
  const docType = String(task.docType ?? task.doc_type ?? "");
  switch (docType) {
    case "sales_order":
    case "proforma":
      return "Sales";
    case "sales_invoice":
      return /payment|utr|receiv/.test(stage + action) ? "Finance" : "Sales";
    case "purchase_order":
    case "purchase_invoice":
      return "Procurement";
    case "grn":
    case "dispatch":
      return "Warehouse";
    case "payment":
      return "Finance";
    default:
      return "Finance";
  }
}

async function readBounded(
  entityType: string,
  clientId: string | undefined,
  maxItems: number,
): Promise<{ items: any[]; partial: boolean }> {
  if (clientId) {
    const page = await db.queryByGSI1(clientId, {
      entityType,
      limit: maxItems + 1,
      reverse: true,
    });
    const items = page.items as any[];
    return {
      items: items.slice(0, maxItems),
      partial: items.length > maxItems || Boolean(page.lastKey),
    };
  }
  try {
    const items = (await db.scanByType(entityType, {
      maxItems,
      pageSize: 500,
    })) as any[];
    return { items, partial: false };
  } catch {
    // DynamoReadLimitError: the dataset is larger than the summary budget.
    return { items: [], partial: true };
  }
}

function personaForRoles(roles: string[]): { role: string; areas: CommandArea[] } {
  if (roles.includes("factor_admin") || roles.includes("super_admin")) return PERSONA.factor_admin;
  for (const role of ["treasury", "operations", "sales_rep", "checker"]) {
    if (roles.includes(role)) return PERSONA[role];
  }
  return { role: "client", areas: ["Sales", "Procurement", "Warehouse", "Finance", "Tally", "Marketplace"] };
}

interface CacheEntry {
  expiresAt: number;
  value: CommandSummary;
}

const cache = new Map<string, CacheEntry>();

function cacheKey(
  clientId: string | undefined,
  userId: string | undefined,
  roles: string[],
  area: string | undefined,
  limit: number,
): string {
  return `${clientId ?? "portfolio"}|${userId ?? "anon"}|${roles.slice().sort().join(",")}|${area ?? "all"}|${limit}`;
}

export function invalidateCommandSummaryCache(): void {
  cache.clear();
}

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  submitted: "Submitted",
  sent_for_approval: "Awaiting approval",
  checker_pending: "Awaiting approval",
  pending_approval: "Awaiting approval",
  approved: "Approved",
  confirmed: "Confirmed",
  customer_accepted: "Customer accepted",
  client_acceptance: "Awaiting customer",
  create_proforma: "Proforma required",
  create_invoice: "Ready to invoice",
  record_irn: "Awaiting IRN",
  record_irn_ewb: "Awaiting IRN / E-Way Bill",
  prepare_dispatch: "Ready to prepare dispatch",
  details_submitted: "Dispatch details submitted",
  generate_ewb: "Awaiting E-Way Bill",
  ready_for_dispatch: "Ready to dispatch",
  confirm_dispatch: "Ready to dispatch",
  dispatched: "Dispatched",
  delivered: "Delivered",
  paid: "Paid",
  partially_paid: "Partially paid",
  payment_confirmation: "Awaiting payment verification",
  treasury_payment: "Awaiting payment",
  await_goods: "Awaiting goods",
  create_grn: "Ready for goods receipt",
  stock_check: "Awaiting warehouse approval",
  rejected: "Rejected",
  cancelled: "Cancelled",
  overdue: "Overdue",
};

function humanizeStatus(raw: string | null | undefined, stage?: string | null): string {
  const code = String(raw || stage || "").trim();
  if (!code) return "Pending";
  const key = code.toLowerCase();
  if (STATUS_LABELS[key]) return STATUS_LABELS[key];
  return code.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function deepLinkForAction(input: {
  documentType: string;
  documentId: string;
  stage: string | null;
  linkedDocs?: Array<{ type: string; id: string; number: string | null }>;
}): string {
  const stage = (input.stage ?? "").toLowerCase();
  const id = encodeURIComponent(input.documentId);
  const linked = (t: string) => input.linkedDocs?.find((d) => d.type === t)?.id;

  switch (input.documentType) {
    case "sales_order":
      if (stage === "create_invoice") return `/app/invoices?createFromSo=${id}`;
      if (stage === "create_proforma") return `/app/proformas?createFromSo=${id}&side=sales`;
      return `/app/sales-orders?soId=${id}`;
    case "sales_invoice":
      if (stage === "record_irn" || stage === "record_irn_ewb") return `/app/invoices?irnFor=${id}`;
      if (stage === "record_utr" || stage === "await_payment") return `/app/invoices?utrFor=${id}`;
      if (stage === "prepare_dispatch" || stage === "confirm_dispatch") {
        return `/app/dispatches?createFromInvoice=${id}`;
      }
      return `/app/invoices?view=${id}`;
    case "proforma":
      return `/app/proformas?pfId=${id}`;
    case "purchase_order": {
      if (stage === "create_proforma") return `/app/proformas?createFromPo=${id}&side=purchase`;
      if (stage === "record_supplier_invoice") {
        const pfId = linked("proforma");
        return pfId
          ? `/app/purchases?createFromPo=${id}&createFromPf=${encodeURIComponent(pfId)}`
          : `/app/purchases?createFromPo=${id}`;
      }
      if (stage === "await_goods" || stage === "create_grn") return `/app/grn?createFromPo=${id}`;
      return `/app/purchase-orders?poId=${id}`;
    }
    case "purchase_invoice": {
      if (stage === "await_goods" || stage === "create_grn") {
        const poId = linked("purchase_order");
        return `/app/grn?createFromPo=${encodeURIComponent(poId ?? "")}`;
      }
      return `/app/purchases?openInvoice=${id}`;
    }
    case "grn":
      return `/app/grn?grnId=${id}`;
    case "dispatch":
      return `/app/dispatches?dispatchId=${id}`;
    case "payment":
      return "/app/queue";
    case "inventory":
      return `/app/inventory?productId=${id}`;
    case "tally_batch":
    case "tally_record":
      return "/app/tally-connector";
    case "marketplace_exception":
      return `/app/amazon-exceptions?exceptionId=${id}`;
    default:
      return "/app/tasks";
  }
}

function formatActivitySummary(entry: AuditLog.StoredAuditLogEntry): string {
  const detail = (entry.detail ?? {}) as Record<string, unknown>;
  const docNum =
    typeof detail.docNumber === "string"
      ? detail.docNumber
      : typeof detail.invoiceNumber === "string"
        ? detail.invoiceNumber
        : typeof detail.soNumber === "string"
          ? detail.soNumber
          : typeof detail.poNumber === "string"
            ? detail.poNumber
            : null;
  const actionMap: Record<string, string> = {
    "invoice.created": "Created invoice",
    "invoice.issued": "Issued invoice",
    "invoice.approved": "Approved invoice",
    "invoice.rejected": "Rejected invoice",
    "invoice.irn_recorded": "Uploaded IRN",
    "payment.verified": "Verified payment",
    "payment.rejected": "Rejected payment proof",
    "sales_order.created": "Created sales order",
    "sales_order.approved": "Approved sales order",
    "purchase_order.created": "Created purchase order",
    "dispatch.confirmed": "Confirmed dispatch",
    "grn.created": "Recorded goods receipt",
    "tally.batch_exported": "Exported Tally batch",
    "timeline.note_added": "Added document note",
  };
  const base =
    actionMap[entry.action] ??
    entry.action.replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return docNum ? `${base} (${docNum})` : base;
}

function areaForAuditAction(action: string): CommandArea {
  if (/dispatch|grn|stock|warehouse/.test(action)) return "Warehouse";
  if (/purchase|supplier|vendor/.test(action)) return "Procurement";
  if (/tally/.test(action)) return "Tally";
  if (/amazon|flipkart|myntra|marketplace/.test(action)) return "Marketplace";
  if (/sales_order|proforma|debtor|customer/.test(action)) return "Sales";
  return "Finance";
}

/**
 * Build the Command Centre summary.
 *
 * @param clientId   Effective list scope (undefined = shared portfolio).
 * @param userId     Signed-in user ID (for companyName + greeting name via PK GetItem).
 * @param roles      Signed-in user's roles (drives persona + visible areas).
 * @param tallyClientId Client id used for Tally / Amazon per-client stores.
 * @param limit      Max action rows (capped).
 */
export async function getCommandSummary(opts: {
  clientId?: string;
  userId?: string;
  roles: string[];
  tallyClientId?: string;
  limit?: number;
  area?: CommandArea;
}): Promise<CommandSummary> {
  const maxActions = Math.min(
    config.commandCentre.maxActions,
    Math.max(1, opts.limit ?? 5),
  );
  const key = cacheKey(opts.clientId, opts.userId, opts.roles, opts.area, maxActions);
  const ttl = config.commandCentre.cacheTtlMs;
  if (ttl > 0) {
    const hit = cache.get(key);
    if (hit && hit.expiresAt > Date.now()) return hit.value;
  }

  const clientId = opts.clientId;
  const tallyClientId = opts.tallyClientId ?? "";

  const [
    invoicePage,
    purchasePage,
    productPage,
    movementPage,
    taskPage,
    tallyData,
    exceptionData,
    syncData,
    cash,
    userDoc,
    tallyConfig,
    auditEntries,
  ] = await Promise.all([
    readBounded("Invoice", clientId, config.commandCentre.maxInvoiceItems),
    readBounded("PurchaseInvoice", clientId, config.commandCentre.maxPurchaseInvoiceItems),
    readBounded("Product", clientId, config.commandCentre.maxProductItems),
    readBounded("StockMovement", clientId, config.commandCentre.maxStockMovementItems),
    readBounded("WorkflowTask", clientId, config.commandCentre.maxTaskItems),
    loadTally(tallyClientId),
    loadMarketplace(tallyClientId),
    loadMarketplaceSync(tallyClientId),
    CashFlowEngine.getSummary(undefined).catch(() => null),
    opts.userId ? db.getItem(`USER#${opts.userId}`).catch(() => null) : Promise.resolve(null),
    Tally.getConfig("shared").catch(() => null),
    AuditLog.list({ limit: 25 }).catch(() => [] as AuditLog.StoredAuditLogEntry[]),
  ]);

  const tasks = (taskPage.items as WorkflowTask.WorkflowTask[]).filter((t) => t.status === "open");
  const tasksPartial = taskPage.partial;

  const today = todayYMD();

  // ── Receivables: open invoice balances (amount − amount received) ─────────
  const receivables = { total: 0, count: 0, overdueTotal: 0, overdueCount: 0 };
  for (const inv of invoicePage.items as Invoice.Invoice[]) {
    const status = String(inv.status ?? "");
    if (["paid", "cancelled", "rejected"].includes(status)) continue;
    const balance = Invoice.balanceOutstanding(inv);
    if (balance <= 0.005) continue;
    receivables.total = round2(receivables.total + balance);
    receivables.count += 1;
    if (inv.dueDate && String(inv.dueDate).slice(0, 10) < today) {
      receivables.overdueTotal = round2(receivables.overdueTotal + balance);
      receivables.overdueCount += 1;
    }
  }

  // ── Payables: open purchase-invoice balances ──────────────────────────────
  const payables = { total: 0, count: 0, overdueTotal: 0, overdueCount: 0 };
  for (const pi of purchasePage.items as PurchaseInvoice.PurchaseInvoice[]) {
    const status = String(pi.status ?? "");
    if (["paid", "cancelled"].includes(status)) continue;
    const balance = round2(
      Number(pi.balanceDue) ||
        Math.max(0, Number(pi.amount) - Number(pi.amountPaid) - Number(pi.creditAdjusted)),
    );
    if (balance <= 0.005) continue;
    payables.total = round2(payables.total + balance);
    payables.count += 1;
    if (pi.dueDate && String(pi.dueDate).slice(0, 10) < today) {
      payables.overdueTotal = round2(payables.overdueTotal + balance);
      payables.overdueCount += 1;
    }
  }

  // ── Inventory: live stock vs reorder level ────────────────────────────────
  const stockByProduct = new Map<string, number>();
  let latestMovement: string | null = null;
  for (const m of movementPage.items as any[]) {
    if ((m.status ?? "confirmed") !== "confirmed") continue;
    const pid = String(m.productId ?? m.product_id ?? "");
    if (!pid) continue;
    const sign = m.direction === "in" ? 1 : -1;
    stockByProduct.set(pid, (stockByProduct.get(pid) ?? 0) + sign * Number(m.quantity || 0));
    const stamp = m.updatedAt ?? m.createdAt ?? m.updated_at ?? m.created_at ?? null;
    if (stamp && (!latestMovement || stamp > latestMovement)) latestMovement = stamp;
  }
  const inventoryAlerts: Array<{
    id: string;
    sku: string;
    name: string;
    stock: number;
    reorderLevel: number;
    status: "Out of Stock" | "Low Stock";
  }> = [];
  let activeProducts = 0;
  const inventoryComplete = !productPage.partial && !movementPage.partial;
  for (const p of inventoryComplete ? (productPage.items as any[]) : []) {
    if (String(p.status ?? "active") !== "active") continue;
    activeProducts += 1;
    const pid = String(p.id);
    const stock = stockByProduct.get(pid) ?? 0;
    const reorder = Number(p.reorderLevel ?? p.reorder_level ?? 0) || 0;
    if (stock <= 0) {
      inventoryAlerts.push({ id: pid, sku: String(p.sku ?? "-"), name: String(p.name ?? ""), stock, reorderLevel: reorder, status: "Out of Stock" });
    } else if (reorder > 0 && stock <= reorder) {
      inventoryAlerts.push({ id: pid, sku: String(p.sku ?? "-"), name: String(p.name ?? ""), stock, reorderLevel: reorder, status: "Low Stock" });
    }
  }
  inventoryAlerts.sort((a, b) => a.stock - b.stock);
  const outOfStock = inventoryAlerts.filter((a) => a.status === "Out of Stock").length;
  const lowStock = inventoryAlerts.length - outOfStock;

  // ── Workflow tasks → next actions + pending counts ────────────────────────
  const actions: CommandAction[] = [];
  let salesPending = 0;
  let salesPendingValue = 0;
  let purchasePending = 0;
  let irnPending = 0;
  let ewayPending = 0;

  for (const t of tasks) {
    const area = areaForTask(t);
    const stage = String(t.stage ?? "");
    if (area === "Sales") {
      salesPending += 1;
      salesPendingValue += Number(t.amount || 0);
    } else if (area === "Procurement") {
      purchasePending += 1;
    }
    if (/irn/i.test(stage) || /irn/i.test(String(t.requiredAction ?? ""))) irnPending += 1;
    if (/eway|ewb/i.test(stage) || /eway|ewb/i.test(String(t.requiredAction ?? ""))) ewayPending += 1;

    const documentType = String(t.docType ?? "");
    const documentId = String(t.docId ?? "");
    actions.push({
      id: String(t.id),
      area,
      documentType,
      documentId,
      stage: stage || null,
      documentNumber: t.docNumber ?? null,
      counterparty: t.counterparty ?? null,
      status: t.docStatus ?? null,
      statusLabel: humanizeStatus(t.docStatus, stage),
      owner: String(t.ownerRole ?? "Operations").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      nextAction: String(t.requiredAction ?? "Review document"),
      dueDate: t.dueDate ?? null,
      priority: priorityOf(t.priority),
      ageDays: daysAgo(t.createdAt),
      deepLink: deepLinkForAction({
        documentType,
        documentId,
        stage: stage || null,
        linkedDocs: t.linkedDocs ?? [],
      }),
      linkedDocs: t.linkedDocs ?? [],
    });
  }

  // Tally validation / failed export items become Tally actions (top 3).
  for (const rec of tallyData.attentionRecords.slice(0, 3)) {
    actions.push({
      id: `tally-${rec.sourceId}`,
      area: "Tally",
      documentType: "tally_record",
      documentId: rec.sourceId,
      stage: "validation_required",
      documentNumber: rec.docNumber ?? rec.sourceLabel,
      counterparty: rec.party ?? null,
      status: rec.status,
      statusLabel: rec.status === "Needs Review" ? "Validation required" : "Export failed",
      owner: "Finance",
      nextAction: "Review batch",
      dueDate: null,
      priority: rec.status === "Needs Review" ? "High" : "Critical",
      ageDays: 0,
      deepLink: "/app/tally-connector",
      linkedDocs: [],
    });
  }

  // Inventory alerts become warehouse actions (top 5 only).
  for (const alert of inventoryAlerts.slice(0, 5)) {
    actions.push({
      id: `inventory-${alert.id}`,
      area: "Warehouse",
      documentType: "inventory",
      documentId: alert.id,
      stage: alert.status === "Out of Stock" ? "out_of_stock" : "low_stock",
      documentNumber: alert.sku,
      counterparty: alert.name,
      status: alert.status,
      statusLabel: alert.status,
      owner: "Warehouse",
      nextAction: alert.status === "Out of Stock" ? "Reorder SKU" : "Raise replenishment",
      dueDate: null,
      priority: alert.status === "Out of Stock" ? "Critical" : "High",
      ageDays: 0,
      deepLink: `/app/inventory?productId=${encodeURIComponent(alert.id)}`,
      linkedDocs: [],
    });
  }

  // Marketplace exceptions become Marketplace actions.
  const openExceptions = exceptionData.filter(
    (e) => !["Resolved", "Closed"].includes(String(e.currentStatus)),
  );
  for (const ex of openExceptions) {
    actions.push({
      id: `marketplace-${ex.id}`,
      area: "Marketplace",
      documentType: "marketplace_exception",
      documentId: ex.id,
      stage: String(ex.errorReason ?? "exception"),
      documentNumber: ex.affectedOrder ?? null,
      counterparty: ex.affectedItem ?? ex.errorMessage ?? null,
      status: ex.currentStatus,
      statusLabel: ex.currentStatus === "Open" ? "Awaiting resolution" : String(ex.currentStatus),
      owner: ex.responsibleUser || "Warehouse",
      nextAction: "Resolve exception",
      dueDate: null,
      priority: "High",
      ageDays: daysAgo(ex.createdAt),
      deepLink: `/app/amazon-exceptions?exceptionId=${encodeURIComponent(ex.id)}`,
      linkedDocs: [],
    });
  }

  actions.sort((a, b) => {
    const p = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (p !== 0) return p;
    const da = a.dueDate ?? "9999-12-31";
    const dbb = b.dueDate ?? "9999-12-31";
    if (da !== dbb) return da.localeCompare(dbb);
    return b.ageDays - a.ageDays;
  });

  // ── Persona + health ──────────────────────────────────────────────────────
  const persona = personaForRoles(opts.roles);
  const criticalExceptions = openExceptions.filter(
    (e) => String(e.errorReason ?? "").toLowerCase().includes("auth"),
  ).length;

  const reasons: string[] = [];
  if (receivables.overdueCount > 0)
    reasons.push(`${receivables.overdueCount} overdue receivable${receivables.overdueCount === 1 ? "" : "s"}`);
  if (payables.overdueCount > 0)
    reasons.push(`${payables.overdueCount} overdue payable${payables.overdueCount === 1 ? "" : "s"}`);
  if (outOfStock > 0) reasons.push(`${outOfStock} SKU${outOfStock === 1 ? "" : "s"} out of stock`);
  if (tallyData.kpis.failed > 0) reasons.push(`${tallyData.kpis.failed} Tally item${tallyData.kpis.failed === 1 ? "" : "s"} failed`);
  if (openExceptions.length > 0)
    reasons.push(`${openExceptions.length} marketplace exception${openExceptions.length === 1 ? "" : "s"}`);

  const cashStatus = String((cash as any)?.cashStatus ?? "").toUpperCase();
  let health: CommandSummary["health"]["status"] = "Healthy";
  if (cashStatus === "RED" || criticalExceptions > 0 || tallyData.kpis.failed > 0) health = "Critical";
  else if (reasons.length > 0) health = "Attention";

  const actionCounts: Record<CommandArea, number> = {
    Sales: 0,
    Procurement: 0,
    Warehouse: 0,
    Finance: 0,
    Tally: 0,
    Marketplace: 0,
  };
  for (const action of actions) {
    if (persona.areas.includes(action.area)) actionCounts[action.area] += 1;
  }

  const visibleActions = actions.filter(
    (a) => persona.areas.includes(a.area) && (!opts.area || a.area === opts.area),
  );
  const totalOpenActions = Object.values(actionCounts).reduce((a, b) => a + b, 0);

  const NOISE_PREFIXES = ["auth.", "csrf.", "view_as.", "access.denied"];
  const recentActivity: RecentActivityItem[] = auditEntries
    .filter((e) => !NOISE_PREFIXES.some((p) => String(e.action ?? "").startsWith(p)))
    .filter((e) => persona.areas.includes(areaForAuditAction(String(e.action ?? ""))))
    .slice(0, 8)
    .map((e) => ({
      id: String(e.id),
      timestamp: String(e.createdAt),
      actor: String(e.actorEmail ? e.actorEmail.split("@")[0] : "System"),
      summary: formatActivitySummary(e),
      area: areaForAuditAction(String(e.action ?? "")),
      deepLink: null,
    }));

  const lastRefresh: Record<string, string | null> = {
    cash: null,
    tally: tallyData.lastRefresh,
    marketplace: syncData.lastRefresh,
    inventory: latestMovement,
  };
  const timestamps = Object.values(lastRefresh).filter((x): x is string => Boolean(x));
  lastRefresh.overall = timestamps.length
    ? timestamps.sort().slice(-1)[0]
    : null;

  const companyName =
    String((userDoc as any)?.companyName || (tallyConfig as any)?.companyName || "").trim() || null;
  const userGreetingName =
    String((userDoc as any)?.contactName || "").trim() ||
    ((userDoc as any)?.email ? String((userDoc as any).email).split("@")[0] : null);

  const summary: CommandSummary = {
    asOf: new Date().toISOString(),
    companyName,
    userGreetingName,
    role: persona.role,
    visibleAreas: persona.areas,
    health: { status: health, reasons },
    lastRefresh,
    kpis: {
      availableCash: {
        value: round2(Number((cash as any)?.currentAvailableCash ?? 0)),
        partial: !cash,
      },
      receivables: { ...receivables, partial: invoicePage.partial },
      payables: { ...payables, partial: purchasePage.partial },
      salesPending: { count: salesPending, value: round2(salesPendingValue), partial: tasksPartial },
      purchasePending: { count: purchasePending, partial: tasksPartial },
      inventory: { outOfStock, lowStock, skuCount: activeProducts, partial: productPage.partial || movementPage.partial },
      tally: { ...tallyData.kpis, partial: tallyData.partial },
      irn: { pending: irnPending, partial: tasksPartial },
      ewayBill: { pending: ewayPending, partial: tasksPartial },
      marketplace: {
        openExceptions: openExceptions.length,
        critical: criticalExceptions,
        partial: exceptionData.length >= 500,
      },
    },
    actions: visibleActions.slice(0, maxActions),
    actionCounts,
    totalOpenActions,
    recentActivity,
  };

  if (ttl > 0) cache.set(key, { expiresAt: Date.now() + ttl, value: summary });
  return summary;
}

async function loadTally(clientId: string): Promise<{
  kpis: { awaitingExport: number; needsReview: number; failed: number };
  attentionRecords: Array<{ sourceId: string; sourceLabel: string; docNumber: string | null; party: string | null; status: string }>;
  lastRefresh: string | null;
  partial: boolean;
}> {
  if (!clientId) {
    return {
      kpis: { awaitingExport: 0, needsReview: 0, failed: 0 },
      attentionRecords: [],
      lastRefresh: null,
      partial: true,
    };
  }
  try {
    const [batches, records] = await Promise.all([
      Tally.listBatchSummaries(clientId, { limit: 200 }),
      Tally.listExportRecords(clientId),
    ]);
    const awaitingExport = records.filter((r) =>
      ["Ready", "Needs Review", "Validation Failed"].includes(String(r.status)),
    ).length;
    const needsReview = records.filter((r) => r.status === "Needs Review").length;
    const failed = records.filter((r) =>
      ["Failed", "Validation Failed"].includes(String(r.status)),
    ).length;
    const attentionRecords = records
      .filter((r) => ["Needs Review", "Failed", "Validation Failed"].includes(String(r.status)))
      .slice(0, 5)
      .map((r) => ({
        sourceId: String(r.sourceId ?? r.docNumber ?? "batch"),
        sourceLabel: String(r.sourceLabel ?? "Tally Voucher"),
        docNumber: r.docNumber ?? null,
        party: r.voucherType ? `${r.voucherType}` : null,
        status: String(r.status),
      }));
    return {
      kpis: { awaitingExport, needsReview, failed },
      attentionRecords,
      lastRefresh: batches[0]?.generatedAt ?? null,
      partial: false,
    };
  } catch {
    return {
      kpis: { awaitingExport: 0, needsReview: 0, failed: 0 },
      attentionRecords: [],
      lastRefresh: null,
      partial: true,
    };
  }
}

async function loadMarketplace(clientId: string): Promise<AmazonException.MarketplaceAmazonException[]> {
  if (!clientId) return [];
  try {
    return await AmazonException.list(clientId);
  } catch {
    return [];
  }
}

async function loadMarketplaceSync(clientId: string): Promise<{ lastRefresh: string | null }> {
  if (!clientId) return { lastRefresh: null };
  try {
    const rows = await AmazonSync.list(clientId);
    let latest: string | null = null;
    for (const row of rows) {
      const stamp = row.lastSuccessfulAt ?? row.lastSyncAt ?? row.lastAttemptedAt ?? null;
      if (stamp && (!latest || stamp > latest)) latest = stamp;
    }
    return { lastRefresh: latest };
  } catch {
    return { lastRefresh: null };
  }
}
