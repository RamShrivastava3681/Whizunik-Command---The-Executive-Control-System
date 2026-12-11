/**
 * WhizUnik Command — Auto-Prepared Tally Batches
 *
 * Phase 4 deliverable: Zero-search Tally batches.
 * Tally batches are auto-prepared and surfaced here — finance users never
 * have to search manually. Shows batches needing review, ready batches,
 * and already-exported batches.
 */

import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, FileText, RefreshCw, Clock, Package, Wallet, ArrowRight } from "lucide-react";
import api from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/tally-auto-batches")({
  component: TallyAutoBatchesPage,
});

function TallyAutoBatchesPage() {
  const { user } = useAuth();
  const [refreshing, setRefreshing] = useState(false);

  const q = useQuery({
    queryKey: ["tally-auto-batches"],
    queryFn: async () => {
      setRefreshing(true);
      try {
        return await api.tallyAutoBatches.list();
      } finally {
        setRefreshing(false);
      }
    },
    staleTime: 60_000,
    retry: 1,
  });

  const data = q.data;
  const attention = data?.attention ?? [];
  const ready = data?.ready ?? [];
  const exported = data?.exported ?? [];

  if (q.isLoading && !data) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-12 text-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#0067c2]/30 border-t-[#0067c2]" />
        <p className="mt-4 text-sm text-muted-foreground">Loading Tally batches…</p>
      </div>
    );
  }

  if (q.isError && !data) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-12 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-[#b45309]" />
        <h2 className="mt-3 text-base font-semibold text-foreground">Unable to load Tally batches</h2>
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
            <FileText className="h-4 w-4 text-[#0067c2]" />
            <span>Control › Tally</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Auto-Prepared Tally Batches</h1>
          <p className="text-sm text-muted-foreground">
            Tally batches are auto-prepared — no manual search needed. Review batches needing attention,
            export ready batches, and track exported batches in one place.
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
          <Link
            to="/app/tally-connector"
            className="inline-flex items-center gap-2 rounded-lg bg-[#0067c2] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#005bab]"
          >
            Open Tally Connector <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
        <StatCard
          icon={AlertTriangle}
          label="Needs attention"
          value={attention.length}
          tone="critical"
          subtitle="Review before export"
        />
        <StatCard
          icon={CheckCircle2}
          label="Ready to export"
          value={ready.length}
          tone="success"
          subtitle="Click to export"
        />
        <StatCard
          icon={Package}
          label="Exported"
          value={exported.length}
          tone="neutral"
          subtitle="Already in Tally"
        />
      </div>

      {/* Needs attention section */}
      {attention.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <div className="border-b border-border bg-[#fef3c7] px-4 py-3 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[#b45309]" />
            <span className="text-sm font-semibold text-[#b45309]">Needs review before export</span>
            <span className="ml-auto text-[10px] font-semibold text-[#b45309]">{attention.length} batch(es)</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-[#fef3c7]/50">
                <tr>
                  <th className="px-4 py-2 text-left text-[10px] font-semibold text-[#b45309] uppercase">Batch</th>
                  <th className="px-4 py-2 text-left text-[10px] font-semibold text-[#b45309] uppercase">Type</th>
                  <th className="px-4 py-2 text-left text-[10px] font-semibold text-[#b45309] uppercase">Records</th>
                  <th className="px-4 py-2 text-right text-[10px] font-semibold text-[#b45309] uppercase">Errors</th>
                  <th className="px-4 py-2 text-left text-[10px] font-semibold text-[#b45309] uppercase">Status</th>
                  <th className="px-4 py-2 text-left text-[10px] font-semibold text-[#b45309] uppercase">Generated</th>
                  <th className="px-4 py-2 text-right text-[10px] font-semibold text-[#b45309] uppercase">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {attention.map((b: any) => (
                  <tr key={b.id} className="hover:bg-[#fef3c7]/30">
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs text-foreground">{b.batchNumber}</div>
                      <div className="text-[10px] text-[#b45309]/70">{b.reportName}</div>
                    </td>
                    <td className="px-4 py-3 text-sm text-foreground">{b.exportType}</td>
                    <td className="px-4 py-3 text-right num text-sm">{b.recordCount ?? 0}</td>
                    <td className="px-4 py-3 text-right num text-sm text-[#b45309]">{b.errorCount ?? 0}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center rounded-full border border-[#fde68a] bg-[#fef3c7] text-[10px] font-semibold text-[#b45309] px-2 py-0.5">
                        {b.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">
                      {b.generatedAt ? new Date(b.generatedAt).toLocaleDateString("en-IN") : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to="/app/tally-connector"
                        search={{ batchId: b.id }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0067c2] hover:underline"
                      >
                        Review <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Ready section */}
      {ready.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs mt-6">
          <div className="border-b border-border bg-[#dcfce7] px-4 py-3 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#15803d]" />
            <span className="text-sm font-semibold text-[#15803d]">Ready to export</span>
            <span className="ml-auto text-[10px] font-semibold text-[#15803d]">{ready.length} batch(es)</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-[#dcfce7]/50">
                <tr>
                  <th className="px-4 py-2 text-left text-[10px] font-semibold text-[#15803d] uppercase">Batch</th>
                  <th className="px-4 py-2 text-left text-[10px] font-semibold text-[#15803d] uppercase">Type</th>
                  <th className="px-4 py-2 text-right text-[10px] font-semibold text-[#15803d] uppercase">Records</th>
                  <th className="px-4 py-2 text-right text-[10px] font-semibold text-[#15803d] uppercase">Value</th>
                  <th className="px-4 py-2 text-left text-[10px] font-semibold text-[#15803d] uppercase">Generated</th>
                  <th className="px-4 py-2 text-right text-[10px] font-semibold text-[#15803d] uppercase">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ready.map((b: any) => (
                  <tr key={b.id} className="hover:bg-[#dcfce7]/30">
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs text-foreground">{b.batchNumber}</div>
                      <div className="text-[10px] text-[#15803d]/70">{b.reportName}</div>
                    </td>
                    <td className="px-4 py-3 text-sm text-foreground">{b.exportType}</td>
                    <td className="px-4 py-3 text-right num text-sm">{b.recordCount ?? 0}</td>
                    <td className="px-4 py-3 text-right num text-sm">
                      ₹{Number(b.totals?.grandTotal || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">
                      {b.generatedAt ? new Date(b.generatedAt).toLocaleDateString("en-IN") : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to="/app/tally-connector"
                        search={{ batchId: b.id, action: "export" }}
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-[#0067c2] hover:bg-[#e9f3fe] hover:text-[#005bab]"
                      >
                        Export <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Exported section (collapsed by default) */}
      {exported.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs mt-6">
          <div className="border-b border-border px-4 py-3 flex items-center gap-2 cursor-pointer">
            <Package className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-semibold text-muted-foreground">Exported batches</span>
            <span className="ml-auto text-[10px] font-semibold text-muted-foreground">{exported.length} batch(es)</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/50">
                <tr>
                  <th className="px-4 py-2 text-left text-[10px] font-semibold text-muted-foreground uppercase">Batch</th>
                  <th className="px-4 py-2 text-left text-[10px] font-semibold text-muted-foreground uppercase">Type</th>
                  <th className="px-4 py-2 text-right text-[10px] font-semibold text-muted-foreground uppercase">Records</th>
                  <th className="px-4 py-2 text-left text-[10px] font-semibold text-muted-foreground uppercase">Status</th>
                  <th className="px-4 py-2 text-left text-[10px] font-semibold text-muted-foreground uppercase">Exported</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {exported.map((b: any) => (
                  <tr key={b.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs text-foreground">{b.batchNumber}</div>
                    </td>
                    <td className="px-4 py-3 text-sm text-foreground">{b.exportType}</td>
                    <td className="px-4 py-3 text-right num text-sm">{b.recordCount ?? 0}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center rounded-full border border-[#bbf7d0] bg-[#dcfce7] text-[10px] font-semibold text-[#15803d] px-2 py-0.5">
                        {b.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">
                      {b.downloadedAt ? new Date(b.downloadedAt).toLocaleDateString("en-IN") : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Empty state */}
      {attention.length === 0 && ready.length === 0 && exported.length === 0 && (
        <div className="rounded-lg border border-border bg-card p-16 text-center">
          <Clock className="h-10 w-10 mx-auto mb-4 opacity-40" />
          <h3 className="text-base font-semibold text-foreground">No Tally batches yet</h3>
          <p className="text-sm text-muted-foreground mt-1">
            Batches appear here automatically as documents are processed.
            Create invoices, payments, and credit notes to generate batches.
          </p>
        </div>
      )}

      {/* Role hint */}
      <div className="mt-6 text-xs text-muted-foreground">
        <p>
          Role: {(user?.roles ?? []).map((r) => r.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())).join(", ")}
        </p>
        <p className="mt-1">
          Tally batches are auto-prepared from your processed documents. Review batches needing attention,
          then export ready batches to Tally — no manual search required.
        </p>
      </div>
    </div>
  );
}

// Small stat card component
function StatCard({ icon: Icon, label, value, tone, subtitle }: { icon: any; label: string; value: number; tone: "critical" | "success" | "neutral"; subtitle: string }) {
  const toneCls =
    tone === "critical"
      ? "border-[#fecaca] bg-[#fee2e2] text-[#b91c1c]"
      : tone === "success"
        ? "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d]"
        : "border-border bg-[#f1f5f9] text-[#475569]";

  return (
    <div className={cn("rounded-lg border px-4 py-4", toneCls)}>
      <div className="flex items-center gap-2 mb-2">
        <Icon className="h-4 w-4" />
        <span className="text-xs font-semibold uppercase tracking-wider text-current">{label}</span>
      </div>
      <p className="text-2xl font-bold text-current num">{value}</p>
      <p className="text-[10px] text-current/70 mt-1">{subtitle}</p>
    </div>
  );
}

// ArrowRight2 alias removed — using ArrowRight directly
