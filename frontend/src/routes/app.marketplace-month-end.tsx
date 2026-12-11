/**
 * WhizUnik Command — Month-End Marketplace Register
 *
 * Phase 4 deliverable: Marketplace invoices isolated in a dedicated
 * month-end register. Settlements are grouped by month with gross sales,
 * fees, deductions, refunds, and net settlement. Each settlement links to
 * its reconciliation status — no marketplace invoice is mixed with
 * domestic invoices.
 */

import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowRight, Calendar, CreditCard, Store, AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import api from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";
import { colors } from "@/lib/design-tokens";

export const Route = createFileRoute("/app/marketplace-month-end")({
  component: MarketplaceMonthEndPage,
});

function MarketplaceMonthEndPage() {
  const { user } = useAuth();
  const [refreshing, setRefreshing] = useState(false);

  const q = useQuery({
    queryKey: ["marketplace-month-end-register"],
    queryFn: async () => {
      setRefreshing(true);
      try {
        return await api.marketplaceMonthEnd.register();
      } finally {
        setRefreshing(false);
      }
    },
    staleTime: 60_000,
    retry: 1,
  });

  const data = q.data;
  const months = data?.months ?? [];
  const totalMonths = data?.totalMonths ?? 0;

  const grandTotals = months.reduce(
    (acc, m) => ({
      grossSales: acc.grossSales + Number(m.grossSales || 0),
      fees: acc.fees + Number(m.marketplaceFees || 0),
      deductions: acc.deductions + Number(m.deductions || 0),
      refunds: acc.refunds + Number(m.refundsReturns || 0),
      net: acc.net + Number(m.netSettlement || 0),
      orders: acc.orders + Number(m.orderCount || 0),
      pending: acc.pending + Number(m.pendingCount || 0),
      reconciled: acc.reconciled + Number(m.reconciledCount || 0),
    }),
    { grossSales: 0, fees: 0, deductions: 0, refunds: 0, net: 0, orders: 0, pending: 0, reconciled: 0 },
  );

  if (q.isLoading && !data) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-12 text-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#0067c2]/30 border-t-[#0067c2]" />
        <p className="mt-4 text-sm text-muted-foreground">Loading month-end register…</p>
      </div>
    );
  }

  if (q.isError && !data) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-12 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-[#b45309]" />
        <h2 className="mt-3 text-base font-semibold text-foreground">Unable to load register</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {q.error instanceof Error ? q.error.message : "Try again."}
        </p>
        <button
          type="button"
          onClick={() => q.refetch()}
          className="mt-4 inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:border-primary/40 hover:text-primary"
        >
          <RefreshCw className="h-4 w-4" /> Try again
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 md:px-8 md:py-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-2">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
            <Store className="h-4 w-4 text-[#0067c2]" />
            <span>Control › Marketplace</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Month-End Marketplace Register</h1>
          <p className="text-sm text-muted-foreground">
            Marketplace invoices are isolated here — never mixed with domestic invoices.
            Reconcile each settlement against its bank receipt at month-end.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => q.refetch()}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2 text-sm font-semibold text-foreground hover:border-primary/40 hover:text-primary disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Grand totals strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Total orders</p>
          <p className="text-xl font-bold text-foreground num">{grandTotals.orders.toLocaleString()}</p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Gross sales</p>
          <p className="text-xl font-bold text-foreground num">₹{grandTotals.grossSales.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Fees + deductions</p>
          <p className="text-xl font-bold text-foreground num">
            ₹{(grandTotals.fees + grandTotals.deductions + grandTotals.refunds).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Net settlement</p>
          <p className="text-xl font-bold text-foreground num">₹{grandTotals.net.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</p>
        </div>
      </div>

      {/* Month cards */}
      <div className="space-y-3">
        {months.length === 0 ? (
          <div className="rounded-lg border border-border bg-card p-12 text-center">
            <Store className="h-8 w-8 mx-auto mb-3 opacity-40" />
            <p className="text-sm text-muted-foreground">
              No marketplace settlements recorded yet.
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Settlements appear here once Amazon / Flipkart / Myntra payouts are recorded.
            </p>
          </div>
        ) : (
          months.map((month) => (
            <div
              key={month.period}
              className="overflow-hidden rounded-xl border border-border bg-card shadow-xs"
            >
              <div className="border-b border-border bg-[#f1f5f9] px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-semibold text-foreground">
                    {month.period?.replace(/^(\d{4})-(\d{2})$/, "$2/$1") ?? month.period}
                  </span>
                  <span className="ml-auto text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {month.marketplace}
                  </span>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-foreground num">
                    ₹{Number(month.netSettlement || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                  </p>
                  <p className="text-[10px] text-muted-foreground">Net settlement</p>
                </div>
              </div>
              <div className="px-4 py-3">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs mb-3">
                  <div>
                    <p className="text-muted-foreground font-semibold uppercase tracking-wider">Orders</p>
                    <p className="text-foreground">{month.orderCount}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground font-semibold uppercase tracking-wider">Gross</p>
                    <p className="text-foreground num">₹{Number(month.grossSales || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground font-semibold uppercase tracking-wider">Fees + deductions</p>
                    <p className="text-[b45309] font-semibold num">
                      ₹{(Number(month.marketplaceFees || 0) + Number(month.deductions || 0) + Number(month.refundsReturns || 0)).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground font-semibold uppercase tracking-wider">Status</p>
                    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                      month.pendingCount > 0
                        ? "border-[#fde68a] bg-[#fef3c7] text-[#b45309]"
                        : "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d]"
                    }`}>
                      {month.pendingCount > 0 ? `${month.pendingCount} pending` : "All reconciled"}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border bg-[#f1f5f9]">
                      <tr>
                        <th className="px-4 py-2 text-left text-[10px] font-semibold text-muted-foreground uppercase">Reference</th>
                        <th className="px-4 py-2 text-left text-[10px] font-semibold text-muted-foreground uppercase">Period</th>
                        <th className="px-4 py-2 text-right text-[10px] font-semibold text-muted-foreground uppercase">Gross</th>
                        <th className="px-4 py-2 text-right text-[10px] font-semibold text-muted-foreground uppercase">Fees</th>
                        <th className="px-4 py-2 text-right text-[10px] font-semibold text-muted-foreground uppercase">Net</th>
                        <th className="px-4 py-2 text-left text-[10px] font-semibold text-muted-foreground uppercase">Status</th>
                        <th className="px-4 py-2 text-left text-[10px] font-semibold text-muted-foreground uppercase">Reconciled</th>
                        <th className="px-4 py-2 text-right text-[10px] font-semibold text-muted-foreground uppercase">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {month.settlements.map((s: any) => (
                        <tr key={s.id} className="hover:bg-muted/30">
                          <td className="px-4 py-3">
                            <div className="font-mono text-xs text-foreground">{s.reference ?? s.id.slice(0, 8)}</div>
                            <div className="text-[10px] text-muted-foreground">{s.marketplace}</div>
                          </td>
                          <td className="px-4 py-3 text-sm text-muted-foreground">
                            {s.period ?? "—"}
                          </td>
                          <td className="px-4 py-3 text-right num text-sm">
                            ₹{Number(s.grossSales || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                          </td>
                          <td className="px-4 py-3 text-right num text-sm text-[#b45309]">
                            -₹{(Number(s.fees || 0) + Number(s.deductions || 0) + Number(s.refunds || 0)).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                          </td>
                          <td className="px-4 py-3 text-right num text-sm font-semibold text-foreground">
                            ₹{Number(s.net || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={cn(
                                "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                                s.status === "RECEIVED"
                                  ? "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d]"
                                  : s.status === "EXPECTED"
                                    ? "border-[#fde68a] bg-[#fef3c7] text-[#b45309]"
                                    : "border-border bg-[#f1f5f9] text-[#475569]",
                              )}
                            >
                              {s.status === "RECEIVED" ? "Received" : s.status === "EXPECTED" ? "Expected" : s.status}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={cn(
                                "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                                s.reconciled
                                  ? "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d]"
                                  : "border-[#fde68a] bg-[#fef3c7] text-[#b45309]",
                              )}
                            >
                              {s.reconciled ? "✓ Yes" : "⚠ No"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Link
                              to="/app/amazon-exceptions"
                              search={{ settlementId: s.id }}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0067c2] hover:underline"
                            >
                              Reconcile <ArrowRight className="h-3 w-3" />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Role hint */}
      <div className="mt-6 text-xs text-muted-foreground">
        <p>
          Role: {(user?.roles ?? []).map((r) => r.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())).join(", ")}
        </p>
        <p className="mt-1">
          The month-end register keeps marketplace invoices isolated — they never appear in the domestic sales register.
          Reconcile each settlement against its bank receipt before closing the month.
        </p>
      </div>
    </div>
  );
}
