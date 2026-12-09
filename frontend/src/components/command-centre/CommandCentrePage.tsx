import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Banknote,
  CheckCircle2,
  Clock,
  FileWarning,
  Package,
  Receipt,
  RefreshCw,
  ShoppingCart,
  Store,
  Wallet,
} from "lucide-react";
import { fmtCompact, fmtFull } from "@/components/command-overview/cards";
import { useCommandSummary } from "@/hooks/useCommandSummary";
import { useAuth } from "@/lib/auth-context";
import { taskTarget } from "@/lib/workflow-target";

type Priority = "Critical" | "High" | "Medium" | "Normal";
type Area = "Sales" | "Procurement" | "Warehouse" | "Finance" | "Tally" | "Marketplace";

type CommandSummary = {
  asOf: string;
  role: string;
  visibleAreas: Area[];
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
    salesPending: { count: number; value: number };
    purchasePending: { count: number };
    inventory: { outOfStock: number; lowStock: number; skuCount: number; partial: boolean };
    tally: { awaitingExport: number; needsReview: number; failed: number; partial: boolean };
    irn: { pending: number };
    ewayBill: { pending: number };
    marketplace: { openExceptions: number; critical: number; partial: boolean };
  };
  actions: Array<{
    id: string;
    area: Area;
    documentType: string;
    documentId: string;
    stage: string | null;
    documentNumber: string | null;
    counterparty: string | null;
    status: string | null;
    owner: string;
    nextAction: string;
    dueDate: string | null;
    priority: Priority;
    ageDays: number;
    linkedDocs: Array<{ type: string; id: string; number: string | null }>;
  }>;
  actionCounts: Record<Area, number>;
};

const AREA_ORDER: Area[] = ["Sales", "Procurement", "Warehouse", "Finance", "Tally", "Marketplace"];

const PRIORITY_TONE: Record<Priority, string> = {
  Critical: "border-destructive/25 bg-destructive/10 text-destructive",
  High: "border-sem-attention/25 bg-sem-attention/10 text-sem-attention",
  Medium: "border-primary/20 bg-primary/10 text-primary",
  Normal: "border-border bg-muted/50 text-muted-foreground",
};

const HEALTH_TONE: Record<string, string> = {
  Healthy: "border-sem-success/25 bg-sem-success/10 text-sem-success",
  Attention: "border-sem-attention/25 bg-sem-attention/10 text-sem-attention",
  Critical: "border-sem-critical/25 bg-sem-critical/10 text-sem-critical",
};

function notAvailable(partial: boolean, value: string): string {
  return partial ? "Not available" : value;
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  if (hour < 21) return "Good evening";
  return "Good night";
}

function when(iso: string | null | undefined): string {
  if (!iso) return "Not available";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Not available";
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function CommandCentrePage() {
  const { user } = useAuth();
  const q = useCommandSummary({ limit: 12 });
  const summary = q.data as CommandSummary | undefined;
  const [activeArea, setActiveArea] = useState<string>("All");
  const userName = user?.contactName || user?.email?.split("@")[0] || "there";

  if (q.isLoading && !summary) {
    return (
      <div className="flex h-64 items-center justify-center gap-3 text-muted-foreground">
        <RefreshCw className="h-5 w-5 animate-spin" /> Loading Command Centre...
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="p-10 text-center text-sm text-muted-foreground">
        Command Centre data is unavailable. Try refreshing.
      </div>
    );
  }

  const areas = AREA_ORDER.filter((a) => summary.visibleAreas.includes(a));
  const visibleActions = summary.actions.filter(
    (a) => summary.visibleAreas.includes(a.area) && (activeArea === "All" || a.area === activeArea),
  );
  const healthReasons = summary.health.reasons.slice(0, 3);

  return (
    <div className="min-h-screen bg-background pb-20 text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-card/95 shadow-sm backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-4 px-6 py-5 md:flex-row md:items-end md:justify-between md:px-8">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-sm bg-blue-900 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-white dark:bg-blue-500 dark:text-blue-950">
                Command Centre
              </span>
              <span
                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${HEALTH_TONE[summary.health.status]}`}
              >
                {summary.health.status === "Healthy" ? (
                  <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                ) : (
                  <AlertTriangle className="mr-1 h-3.5 w-3.5" />
                )}
                {summary.health.status}
              </span>
            </div>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">
              {greeting()}, {userName}.
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {healthReasons.length > 0
                ? healthReasons.join("  ·  ")
                : "Nothing critical needs your attention right now."}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center">
                <Clock className="mr-1.5 h-3.5 w-3.5" />
                Updated {when(summary.lastRefresh.overall ?? summary.asOf)}
              </span>
              <button
                onClick={() => q.refetch()}
                className="flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 font-medium hover:border-primary hover:text-primary"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${q.isFetching ? "animate-spin" : ""}`} />
                Refresh
              </button>
            </div>
            <Link
              to="/app/tasks"
              className="inline-flex items-center rounded-md bg-blue-700 px-5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-800 dark:bg-blue-500 dark:text-blue-950 dark:hover:bg-blue-400"
            >
              Open Action Centre <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1600px] space-y-8 px-4 py-8 md:px-8">
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Kpi
            title="Available Cash"
            value={notAvailable(
              summary.kpis.availableCash.partial,
              fmtFull(summary.kpis.availableCash.value),
            )}
            sub="Live treasury position"
            to="/app/cash-flow"
            icon={<Wallet className="h-4 w-4" />}
          />
          <Kpi
            title="Receivables"
            value={notAvailable(
              summary.kpis.receivables.partial,
              fmtFull(summary.kpis.receivables.total),
            )}
            sub={
              summary.kpis.receivables.overdueCount > 0
                ? `${fmtCompact(summary.kpis.receivables.overdueTotal)} overdue  ·  ${summary.kpis.receivables.count} open`
                : `${summary.kpis.receivables.count} open invoices`
            }
            alert={summary.kpis.receivables.overdueCount > 0}
            to="/app/finance-invoices"
            icon={<Receipt className="h-4 w-4" />}
          />
          <Kpi
            title="Payables"
            value={notAvailable(
              summary.kpis.payables.partial,
              fmtFull(summary.kpis.payables.total),
            )}
            sub={
              summary.kpis.payables.overdueCount > 0
                ? `${fmtCompact(summary.kpis.payables.overdueTotal)} overdue  ·  ${summary.kpis.payables.count} open`
                : `${summary.kpis.payables.count} open bills`
            }
            alert={summary.kpis.payables.overdueCount > 0}
            to="/app/finance-purchases"
            icon={<Banknote className="h-4 w-4" />}
          />
          <Kpi
            title="Next Actions"
            value={String(Object.values(summary.actionCounts).reduce((a, b) => a + b, 0))}
            sub="Across your visible areas"
            to="/app/tasks"
            icon={<Activity className="h-4 w-4" />}
          />
        </section>

        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Mini
            title="Sales pending"
            value={`${summary.kpis.salesPending.count}`}
            sub={`${fmtCompact(summary.kpis.salesPending.value)} in progress`}
            icon={<ShoppingCart className="h-4 w-4" />}
            to="/app/sales-workbench"
          />
          <Mini
            title="Procurement pending"
            value={`${summary.kpis.purchasePending.count}`}
            sub="POs and supplier bills"
            icon={<Package className="h-4 w-4" />}
            to="/app/procurement-workbench"
          />
          <Mini
            title="Inventory alerts"
            value={notAvailable(
              summary.kpis.inventory.partial,
              `${summary.kpis.inventory.outOfStock + summary.kpis.inventory.lowStock}`,
            )}
            sub={
              summary.kpis.inventory.partial
                ? "Summary capped"
                : `${summary.kpis.inventory.outOfStock} out  ·  ${summary.kpis.inventory.lowStock} low  ·  ${summary.kpis.inventory.skuCount} SKUs`
            }
            alert={summary.kpis.inventory.outOfStock > 0}
            icon={<Package className="h-4 w-4" />}
            to="/app/inventory"
          />
          <Mini
            title="Tally & compliance"
            value={notAvailable(summary.kpis.tally.partial, `${summary.kpis.tally.awaitingExport}`)}
            sub={`${summary.kpis.tally.failed} failed  ·  IRN ${summary.kpis.irn.pending}  ·  EWB ${summary.kpis.ewayBill.pending}`}
            alert={summary.kpis.tally.failed > 0}
            icon={<FileWarning className="h-4 w-4" />}
            to="/app/tally-connector"
          />
        </section>

        <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/40 px-5 py-4">
            <div>
              <h2 className="text-lg font-bold">What needs action next</h2>
              <p className="text-xs text-muted-foreground">
                Ordered by priority and due date. Detail lives on each workbench.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {["All", ...areas].map((area) => {
                const count =
                  area === "All"
                    ? areas.reduce((sum, a) => sum + (summary.actionCounts[a] ?? 0), 0)
                    : (summary.actionCounts[area as Area] ?? 0);
                return (
                  <button
                    key={area}
                    onClick={() => setActiveArea(area)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      activeArea === area
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-card text-muted-foreground hover:border-primary/40"
                    }`}
                  >
                    {area} {count}
                  </button>
                );
              })}
            </div>
          </div>

          {visibleActions.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-16 text-center text-sm text-muted-foreground">
              <CheckCircle2 className="h-8 w-8 text-sem-success" />
              No pending actions in your areas.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {visibleActions.map((action) => {
                const target = taskTarget({
                  docType: action.documentType,
                  docId: action.documentId,
                  stage: action.stage,
                  linkedDocs: action.linkedDocs,
                });
                const to = target.to ?? "/app/tasks";
                return (
                  <div
                    key={action.id}
                    className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-muted/30 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${PRIORITY_TONE[action.priority]}`}
                        >
                          {action.priority}
                        </span>
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          {action.area}
                        </span>
                        <span className="text-xs text-muted-foreground"> · </span>
                        <span className="text-xs text-muted-foreground">{action.owner}</span>
                      </div>
                      <p className="mt-1 truncate text-sm font-semibold text-foreground">
                        {action.nextAction}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {action.documentNumber ?? action.documentId}
                        {action.counterparty ? `  ·  ${action.counterparty}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-4 text-xs text-muted-foreground">
                      <span>
                        {action.dueDate
                          ? `Due ${action.dueDate.slice(0, 10)}`
                          : `${action.ageDays}d old`}
                      </span>
                      <Link
                        to={to as never}
                        search={target.search as never}
                        className="inline-flex items-center rounded-md border border-border px-3 py-1.5 font-semibold text-foreground hover:border-primary hover:text-primary"
                      >
                        Open <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="border-t border-border bg-muted/30 px-5 py-3 text-right">
            <Link to="/app/tasks" className="text-xs font-semibold text-primary hover:opacity-80">
              View every action in the Action Centre &rarr;
            </Link>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <RefreshStamp label="Tally" at={summary.lastRefresh.tally} />
          <RefreshStamp label="Marketplace" at={summary.lastRefresh.marketplace} />
          <RefreshStamp label="Inventory" at={summary.lastRefresh.inventory} />
        </section>
      </div>
    </div>
  );
}

function Kpi({
  title,
  value,
  sub,
  alert,
  to,
  icon,
}: {
  title: string;
  value: string;
  sub: string;
  alert?: boolean;
  to: string;
  icon: ReactNode;
}) {
  return (
    <Link
      to={to as never}
      className="group rounded-xl border border-border bg-card p-5 shadow-sm transition-colors hover:border-primary/40"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-[0.11em] text-muted-foreground">
          {title}
        </span>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-primary/15 bg-primary-soft/60 text-primary">
          {icon}
        </span>
      </div>
      <div
        className={`num mt-2 text-2xl font-semibold leading-none ${alert ? "text-sem-critical" : "text-foreground"}`}
      >
        {value}
      </div>
      <div className="mt-2 border-t border-border/60 pt-2 text-xs text-muted-foreground">{sub}</div>
    </Link>
  );
}

function Mini({
  title,
  value,
  sub,
  alert,
  icon,
  to,
}: {
  title: string;
  value: string;
  sub: string;
  alert?: boolean;
  icon: ReactNode;
  to: string;
}) {
  return (
    <Link
      to={to as never}
      className="flex items-center gap-4 rounded-xl border border-border bg-card p-4 shadow-sm transition-colors hover:border-primary/40"
    >
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${alert ? "border-sem-critical/25 bg-sem-critical/10 text-sem-critical" : "border-border bg-muted/50 text-muted-foreground"}`}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <div className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          {title}
        </div>
        <div className="text-lg font-semibold leading-tight">{value}</div>
        <div className="truncate text-xs text-muted-foreground">{sub}</div>
      </div>
    </Link>
  );
}

function RefreshStamp({ label, at }: { label: string; at: string | null }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3 text-xs">
      <span className="flex items-center gap-2 font-semibold text-muted-foreground">
        <Store className="h-4 w-4" /> {label}
      </span>
      <span className="text-muted-foreground">{when(at)}</span>
    </div>
  );
}
