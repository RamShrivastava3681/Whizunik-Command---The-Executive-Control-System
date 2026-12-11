import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  CheckCircle2,
  Clock,
  FileWarning,
  History,
  Package,
  Receipt,
  RefreshCw,
  ShoppingCart,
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
  companyName: string | null;
  userGreetingName: string | null;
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
    salesPending: { count: number; value: number; partial?: boolean };
    purchasePending: { count: number; partial?: boolean };
    inventory: { outOfStock: number; lowStock: number; skuCount: number; partial: boolean };
    tally: { awaitingExport: number; needsReview: number; failed: number; partial: boolean };
    irn: { pending: number; partial?: boolean };
    ewayBill: { pending: number; partial?: boolean };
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
    statusLabel?: string;
    owner: string;
    nextAction: string;
    dueDate: string | null;
    priority: Priority;
    ageDays: number;
    deepLink?: string;
    linkedDocs: Array<{ type: string; id: string; number: string | null }>;
  }>;
  actionCounts: Record<Area, number>;
  totalOpenActions?: number;
  recentActivity?: Array<{
    id: string;
    timestamp: string;
    actor: string;
    summary: string;
    area: Area;
    deepLink: string | null;
  }>;
};

/** Document types that have a unified Phase 2 document shell. */
const SHELL_DOC_TYPES = new Set([
  "sales_order",
  "purchase_order",
  "sales_invoice",
  "purchase_invoice",
  "dispatch",
  "credit_note",
]);

const HEALTH_META: Record<
  "Healthy" | "Attention" | "Critical",
  { label: string; cls: string; dot: string }
> = {
  Healthy: {
    label: "Healthy",
    cls: "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d] dark:border-sem-success/30 dark:bg-sem-success/10 dark:text-sem-success",
    dot: "bg-[#15803d]",
  },
  Attention: {
    label: "Needs attention",
    cls: "border-[#fde68a] bg-[#fef3c7] text-[#b45309] dark:border-sem-attention/30 dark:bg-sem-attention/10 dark:text-sem-attention",
    dot: "bg-[#b45309]",
  },
  Critical: {
    label: "Action blocked",
    cls: "border-[#fecaca] bg-[#fee2e2] text-[#b91c1c] dark:border-sem-critical/30 dark:bg-sem-critical/10 dark:text-sem-critical",
    dot: "bg-[#b91c1c]",
  },
};

function valueOrUnavailable(unavailable: boolean | undefined, formatted: string): string {
  return unavailable ? "Not available" : formatted;
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  if (hour < 21) return "Good evening";
  return "Good night";
}

function formatDueDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const ymd = String(iso).slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  if (ymd === today) return "Today";
  const d = new Date(ymd);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function formatTimestamp(iso: string | null | undefined): string {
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

function humanStatus(status: string | null | undefined, statusLabel?: string): string {
  if (statusLabel) return statusLabel;
  if (!status) return "Pending";
  return String(status)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function parseDeepLink(
  deepLink: string | undefined,
  fallbackTo: string,
  fallbackSearch?: Record<string, string>,
): { to: string; search?: Record<string, string> } {
  if (!deepLink) return { to: fallbackTo, search: fallbackSearch };
  const [path, qs] = deepLink.split("?");
  if (!qs) return { to: path || fallbackTo };
  const search: Record<string, string> = {};
  const params = new URLSearchParams(qs);
  params.forEach((v, k) => {
    search[k] = v;
  });
  return { to: path || fallbackTo, search };
}

export function CommandCentrePage() {
  const { user } = useAuth();
  const q = useCommandSummary({ limit: 5 });
  const summary = q.data as CommandSummary | undefined;

  const userName =
    user?.contactName || summary?.userGreetingName || user?.email?.split("@")[0] || "there";
  const companyName = user?.companyName || summary?.companyName || null;

  if (q.isLoading && !summary) {
    return <CommandCentreSkeleton isSlow={q.isSlow} />;
  }

  if (q.isError && !summary) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-12 md:px-6">
        <div className="rounded-xl border border-border bg-card p-8 text-center shadow-xs">
          <AlertTriangle className="mx-auto h-8 w-8 text-[#b45309]" />
          <h2 className="mt-3 text-base font-semibold text-foreground">
            Unable to load Command Centre
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {q.error instanceof Error
              ? q.error.message
              : "The summary service did not respond in time."}
          </p>
          <button
            type="button"
            onClick={() => q.refetch()}
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:border-primary hover:text-primary"
          >
            <RefreshCw className="h-4 w-4" />
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-12 text-center text-sm text-muted-foreground">
        Command Centre summary is currently Not available.
      </div>
    );
  }

  const health = HEALTH_META[summary.health.status] ?? HEALTH_META.Attention;
  const healthReasons = summary.health.reasons.slice(0, 3);
  const topFiveActions = summary.actions
    .filter((a) => summary.visibleAreas.includes(a.area))
    .slice(0, 5);
  const totalOpenCount =
    summary.totalOpenActions ?? Object.values(summary.actionCounts).reduce((a, b) => a + b, 0);
  const recentActivity = (summary.recentActivity ?? []).slice(0, 6);

  const tallyIrnPartial =
    Boolean(summary.kpis.tally.partial) ||
    Boolean(summary.kpis.irn.partial) ||
    Boolean(summary.kpis.ewayBill.partial);
  const tallyIrnTotal =
    summary.kpis.tally.awaitingExport +
    summary.kpis.irn.pending +
    summary.kpis.ewayBill.pending;

  return (
    <div className="min-h-screen bg-background pb-16 text-foreground">
      <div className="mx-auto max-w-[1440px] space-y-6 py-4">
        {q.isSlow && q.isFetching && (
          <div
            role="status"
            className="flex items-center justify-between rounded-lg border border-[#fde68a] bg-[#fef3c7]/60 px-4 py-2 text-xs font-medium text-[#b45309]"
          >
            <span className="flex items-center gap-2">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              Still refreshing live business numbers…
            </span>
          </div>
        )}

        {/* 1. TOP CONTEXT BAR */}
        <header className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-xs md:flex-row md:items-center md:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              {companyName && (
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {companyName}
                </span>
              )}
              {companyName && <span className="text-muted-foreground/50">·</span>}
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${health.cls}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${health.dot}`} />
                {health.label}
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {greeting()}, {userName}
            </h1>
            <p className="text-sm text-muted-foreground">
              {healthReasons.length > 0
                ? healthReasons.join(" · ")
                : "Operations are running smoothly with no blockers."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              Updated {formatTimestamp(summary.lastRefresh.overall ?? summary.asOf)}
            </span>
            <button
              type="button"
              onClick={() => q.refetch()}
              disabled={q.isFetching}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${q.isFetching ? "animate-spin" : ""}`} />
              Refresh
            </button>
            {/* Strictly ONE primary CTA button on the screen */}
            <Link
              to="/app/tasks"
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#0067c2] px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#005bab]"
            >
              View all work{totalOpenCount > 0 ? ` (${totalOpenCount})` : ""}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </header>

        {/* 2. LIVE KPI STRIP — Strictly 6 cards maximum */}
        <section
          aria-label="Key business metrics"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
        >
          <KpiCardTile
            title="Cash available"
            value={valueOrUnavailable(
              summary.kpis.availableCash.partial,
              fmtFull(summary.kpis.availableCash.value),
            )}
            sub={summary.kpis.availableCash.partial ? "Summary unavailable" : "Live treasury balance"}
            to="/app/cash-flow"
            icon={<Wallet className="h-4 w-4" />}
          />
          <KpiCardTile
            title="Receivables overdue"
            value={valueOrUnavailable(
              summary.kpis.receivables.partial,
              fmtCompact(summary.kpis.receivables.overdueTotal),
            )}
            sub={
              summary.kpis.receivables.partial
                ? "Read budget reached"
                : summary.kpis.receivables.overdueCount > 0
                  ? `${summary.kpis.receivables.overdueCount} overdue · ${fmtCompact(summary.kpis.receivables.total)} open`
                  : `${summary.kpis.receivables.count} open invoices`
            }
            tone={
              summary.kpis.receivables.partial
                ? "neutral"
                : summary.kpis.receivables.overdueCount > 0
                  ? "critical"
                  : "success"
            }
            to="/app/invoices"
            icon={<Receipt className="h-4 w-4" />}
          />
          <KpiCardTile
            title="Payables due"
            value={valueOrUnavailable(
              summary.kpis.payables.partial,
              fmtCompact(summary.kpis.payables.total),
            )}
            sub={
              summary.kpis.payables.partial
                ? "Read budget reached"
                : summary.kpis.payables.overdueCount > 0
                  ? `${summary.kpis.payables.overdueCount} overdue bills`
                  : `${summary.kpis.payables.count} open bills`
            }
            tone={
              summary.kpis.payables.partial
                ? "neutral"
                : summary.kpis.payables.overdueCount > 0
                  ? "attention"
                  : "neutral"
            }
            to="/app/purchases"
            icon={<Banknote className="h-4 w-4" />}
          />
          <KpiCardTile
            title="Sales pending"
            value={valueOrUnavailable(
              summary.kpis.salesPending.partial,
              String(summary.kpis.salesPending.count),
            )}
            sub={
              summary.kpis.salesPending.partial
                ? "Read budget reached"
                : `${fmtCompact(summary.kpis.salesPending.value)} active`
            }
            to="/app/sales-orders"
            icon={<ShoppingCart className="h-4 w-4" />}
          />
          <KpiCardTile
            title="Inventory alerts"
            value={valueOrUnavailable(
              summary.kpis.inventory.partial,
              String(summary.kpis.inventory.outOfStock + summary.kpis.inventory.lowStock),
            )}
            sub={
              summary.kpis.inventory.partial
                ? "Read budget reached"
                : `${summary.kpis.inventory.outOfStock} out · ${summary.kpis.inventory.lowStock} low`
            }
            tone={
              summary.kpis.inventory.partial
                ? "neutral"
                : summary.kpis.inventory.outOfStock > 0
                  ? "critical"
                  : summary.kpis.inventory.lowStock > 0
                    ? "attention"
                    : "success"
            }
            to="/app/inventory"
            icon={<Package className="h-4 w-4" />}
          />
          <KpiCardTile
            title="Tally / IRN pending"
            value={valueOrUnavailable(tallyIrnPartial, String(tallyIrnTotal))}
            sub={
              tallyIrnPartial
                ? "Summary unavailable"
                : `IRN ${summary.kpis.irn.pending} · Tally ${summary.kpis.tally.awaitingExport}`
            }
            tone={
              tallyIrnPartial
                ? "neutral"
                : summary.kpis.tally.failed > 0
                  ? "critical"
                  : tallyIrnTotal > 0
                    ? "attention"
                    : "success"
            }
            to="/app/tally-connector"
            icon={<FileWarning className="h-4 w-4" />}
          />
        </section>

        {/* 3. TOP FIVE URGENT ACTIONS + 4. RECENT ACTIVITY FEED */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section
            aria-label="Top five urgent actions"
            className="overflow-hidden rounded-xl border border-border bg-card shadow-xs lg:col-span-2"
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">Top 5 urgent actions</h2>
                <p className="text-xs text-muted-foreground">
                  What needs attention, who owns it, and the next step.
                </p>
              </div>
              <Link
                to="/app/tasks"
                className="text-xs font-semibold text-[#0067c2] hover:underline"
              >
                View all ({totalOpenCount})
              </Link>
            </div>

            {topFiveActions.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
                <CheckCircle2 className="h-7 w-7 text-[#15803d]" />
                <p className="text-sm font-medium text-foreground">
                  Nothing urgent needs your attention right now.
                </p>
                <p className="text-xs text-muted-foreground">
                  New approvals, compliance checks, and dispatches will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-[#f1f5f9] text-xs font-medium text-[#475569] dark:bg-muted/40 dark:text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Area</th>
                      <th className="px-4 py-2.5">Document</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Owner</th>
                      <th className="px-4 py-2.5">Due date</th>
                      <th className="px-4 py-2.5 text-right">Next action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {topFiveActions.map((action) => {
                      const fallback = taskTarget({
                        docType: action.documentType,
                        docId: action.documentId,
                        stage: action.stage,
                        linkedDocs: action.linkedDocs,
                      });
                      const nav = parseDeepLink(
                        action.deepLink,
                        fallback.to ?? "/app/tasks",
                        fallback.search,
                      );
                      const due = formatDueDate(action.dueDate);
                      const statusText = humanStatus(action.status, action.statusLabel);

                      return (
                        <tr
                          key={action.id}
                          className="transition-colors hover:bg-muted/30"
                        >
                          <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-foreground">
                            {action.area}
                          </td>
                          <td className="px-4 py-3">
                            {SHELL_DOC_TYPES.has(action.documentType) ? (
                              <Link
                                to="/app/document/$docType/$docId"
                                params={{
                                  docType: action.documentType,
                                  docId: action.documentId,
                                }}
                                title="Open the full document record"
                                className="font-mono text-xs font-semibold text-foreground hover:text-[#0067c2] hover:underline"
                              >
                                {action.documentNumber ?? action.documentId}
                              </Link>
                            ) : (
                              <div className="font-mono text-xs font-semibold text-foreground">
                                {action.documentNumber ?? action.documentId}
                              </div>
                            )}
                            {action.counterparty && (
                              <div className="max-w-[180px] truncate text-xs text-muted-foreground">
                                {action.counterparty}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              priority={action.priority}
                              label={statusText}
                            />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-foreground">
                            {action.owner}
                          </td>
                          <td className="num whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                            {due}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <Link
                              to={nav.to as never}
                              search={nav.search as never}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0067c2] hover:underline"
                            >
                              {action.nextAction}
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 4. RECENT ACTIVITY FEED */}
          <section
            aria-label="Recent activity"
            className="overflow-hidden rounded-xl border border-border bg-card shadow-xs"
          >
            <div className="flex items-center gap-2 border-b border-border px-5 py-4">
              <History className="h-4 w-4 text-muted-foreground" />
              <div>
                <h2 className="text-base font-semibold text-foreground">Recent activity</h2>
                <p className="text-xs text-muted-foreground">Latest operational updates</p>
              </div>
            </div>

            {recentActivity.length === 0 ? (
              <div className="px-5 py-12 text-center text-xs text-muted-foreground">
                No recent operational events recorded yet.
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {recentActivity.map((item) => (
                  <li key={item.id} className="px-5 py-3">
                    <p className="text-sm font-medium text-foreground">{item.summary}</p>
                    <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                      <span>
                        {item.actor} · {item.area}
                      </span>
                      <span className="num">{formatTimestamp(item.timestamp)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ priority, label }: { priority: Priority; label: string }) {
  const cls =
    priority === "Critical"
      ? "border-[#fecaca] bg-[#fee2e2] text-[#b91c1c]"
      : priority === "High"
        ? "border-[#fde68a] bg-[#fef3c7] text-[#b45309]"
        : "border-border bg-[#f1f5f9] text-[#475569]";

  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${cls}`}>
      {label}
    </span>
  );
}

function KpiCardTile({
  title,
  value,
  sub,
  tone = "neutral",
  to,
  icon,
}: {
  title: string;
  value: string;
  sub: string;
  tone?: "neutral" | "success" | "attention" | "critical";
  to: string;
  icon: ReactNode;
}) {
  const valueTone =
    tone === "critical"
      ? "text-[#b91c1c]"
      : tone === "attention"
        ? "text-[#b45309]"
        : tone === "success"
          ? "text-[#15803d]"
          : "text-foreground";

  return (
    <Link
      to={to as never}
      className="group flex flex-col justify-between rounded-xl border border-border bg-card p-4 shadow-xs transition-colors hover:border-[#0067c2]/40"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{title}</span>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#e9f3fe] text-[#0067c2]">
          {icon}
        </span>
      </div>
      <div className={`num mt-2 text-2xl font-semibold tracking-tight ${valueTone}`}>
        {value}
      </div>
      <div className="mt-2 truncate border-t border-border/60 pt-2 text-xs text-muted-foreground">
        {sub}
      </div>
    </Link>
  );
}

function CommandCentreSkeleton({ isSlow }: { isSlow: boolean }) {
  return (
    <div className="mx-auto max-w-[1440px] space-y-6 py-4">
      {isSlow && (
        <div className="rounded-lg border border-[#fde68a] bg-[#fef3c7]/60 px-4 py-2 text-xs font-medium text-[#b45309]">
          Loading live operational metrics — this is taking slightly longer than usual…
        </div>
      )}
      <div className="h-28 animate-pulse rounded-xl border border-border bg-card" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-28 animate-pulse rounded-xl border border-border bg-card" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="h-72 animate-pulse rounded-xl border border-border bg-card lg:col-span-2" />
        <div className="h-72 animate-pulse rounded-xl border border-border bg-card" />
      </div>
    </div>
  );
}
