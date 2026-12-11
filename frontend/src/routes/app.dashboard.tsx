import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import {
  ArrowRight,
  Wallet,
  Receipt,
  CreditCard,
  TrendingUp,
  Activity,
  Package,
  ShoppingCart,
  AlertCircle,
  RefreshCw,
  Clock,
  CheckCircle2,
  Calendar,
  Settings,
  Plus,
  Box,
  Truck,
  FileText,
  Search,
  ChevronRight,
  BarChart3,
  Users
} from "lucide-react";
import { useCommandData, num, pick } from "@/components/command-overview/useCommandData";
import { fmtCompact, fmtFull } from "@/components/command-overview/cards";
import { PriorityTable } from "@/components/command-overview/PriorityTable";
import { CommandCentrePage } from "@/components/command-centre/CommandCentrePage";
import { HUB_V2_ENABLED } from "@/lib/feature-flags";
import React, { useState } from "react";

export const Route = createFileRoute("/app/dashboard")({
  component: DashboardRoute,
});

function DashboardRoute() {
  return HUB_V2_ENABLED ? <CommandCentrePage /> : <LegacyDashboard />;
}

function LegacyDashboard() {
  const { user, isAdmin, isSuperAdmin, isTreasury, isOperations, isSalesRep, isChecker } = useAuth();
  const admin = isAdmin || isSuperAdmin;
  const canFinance = admin || isTreasury || isOperations;
  const canSales = admin || isOperations || isSalesRep;
  const canWarehouse = admin || isOperations;
  const canChecker = admin || isChecker;
  const canProcurement = admin || isOperations;

  const d = useCommandData();
  const initialLoading = d.loading;

  const userName = user?.contactName || user?.email?.split('@')[0] || "Executive";

  const [activeTab, setActiveTab] = useState("Sales");

  if (initialLoading) {
    return <div className="p-10 text-center text-muted-foreground flex items-center justify-center h-64"><RefreshCw className="h-6 w-6 animate-spin mr-3" /> Loading Command Centre...</div>;
  }

  const getTabMetrics = () => {
    switch (activeTab) {
      case "Purchases":
        return { label: "Procurement", val: `${d.procurement.count} open POs`, growth: "Live" };
      case "Gross Profit":
        return { label: "Margin", val: "Not available", growth: "Not available" };
      case "Cash Flow":
        return { label: "Net Cash", val: fmtFull(d.availableCash), growth: "Live" };
      default:
        return { label: "Revenue", val: fmtFull(d.sales.acceptedValue), growth: "Live" };
    }
  };
  const metrics = getTabMetrics();

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    if (hour < 21) return "Good evening";
    return "Good night";
  };
  const greeting = getGreeting();

  // Business health is derived from live operational signals — never a
  // hard-coded "Healthy" badge.
  const businessHealth =
    d.inventory.out > 0 || d.receivables.overdueCount > 0
      ? "Needs attention"
      : d.attentionCount > 0 || d.inventory.low > 0
        ? "Watch"
        : "Healthy";

  return (
    <div className="min-h-screen bg-background pb-20 text-foreground">

      {/* 1. EXECUTIVE HEADER */}
      <div className="sticky top-0 z-20 border-b border-border bg-card shadow-sm">
        <div className="px-6 py-5 md:px-8 max-w-[1600px] mx-auto flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <span className="bg-blue-900 text-white dark:bg-blue-500 dark:text-blue-950 text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-sm">
                Command Centre
              </span>
              <span className="text-xs text-muted-foreground font-medium flex items-center">
                <Activity className="h-3.5 w-3.5 mr-1 text-emerald-500 dark:text-emerald-400" /> {businessHealth}
              </span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground mt-2">
              {greeting}, {userName}.
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Here's what needs your attention today.
            </p>
          </div>
          <div className="flex flex-col items-end gap-3">
            <div className="flex items-center gap-4 text-xs text-muted-foreground font-medium">
              <span className="flex items-center"><Calendar className="h-3.5 w-3.5 mr-1.5"/> {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}</span>
              <span className="flex items-center"><Clock className="h-3.5 w-3.5 mr-1.5"/> Auto-refreshes every minute <RefreshCw className="h-3 w-3 ml-2 cursor-pointer hover:text-foreground" onClick={d.refetch.cash}/></span>
              <button className="flex items-center text-muted-foreground hover:text-foreground"><Settings className="h-4 w-4"/></button>
            </div>
            <Link to="/app/tasks" className="bg-blue-700 hover:bg-blue-800 dark:bg-blue-500 dark:hover:bg-blue-400 dark:text-blue-950 text-white text-sm font-semibold py-2 px-5 rounded-md shadow-sm transition-all flex items-center">
              Open Action Centre <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* Business Health Strip */}
        <div className="border-t border-border bg-muted/50">
          <div className="px-6 py-3 md:px-8 max-w-[1600px] mx-auto flex flex-wrap gap-8 text-sm">
             <div className="flex items-center gap-2">
               <span className="text-muted-foreground font-medium">Business Health:</span>
               <span className={`font-bold flex items-center px-2 py-0.5 rounded text-xs ${businessHealth === "Healthy" ? "text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-500/15" : businessHealth === "Watch" ? "text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-500/15" : "text-red-700 dark:text-red-300 bg-red-100 dark:bg-red-500/15"}`}><CheckCircle2 className="h-3.5 w-3.5 mr-1"/> {businessHealth}</span>
             </div>
             <div className="w-px h-5 bg-border"></div>
             <div className="flex items-center gap-2"><span className="text-muted-foreground">Cash:</span> <span className="text-emerald-600 dark:text-emerald-400 font-semibold text-xs">Live</span></div>
             <div className="flex items-center gap-2"><span className="text-muted-foreground">Sales:</span> <span className="text-emerald-600 dark:text-emerald-400 font-semibold text-xs">{d.sales.acceptedCount} confirmed</span></div>
             <div className="flex items-center gap-2"><span className="text-muted-foreground">Inventory:</span> <span className="text-amber-600 dark:text-amber-400 font-semibold text-xs">{d.inventory.low} alerts</span></div>
             <div className="flex items-center gap-2"><span className="text-muted-foreground">Operations:</span> <span className="text-blue-600 dark:text-blue-400 font-semibold text-xs">{d.openTaskCount} pending</span></div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1600px] px-4 py-8 md:px-8 space-y-8">

        {/* 2. TOP EXECUTIVE KPI STRIP (strictly 6 live KPI cards) */}
        <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <KpiBox
            title="Available Cash" value={fmtFull(d.availableCash)}
            trend="Live" trendUp={true}
            sub="Treasury position" to="/app/cash-flow"
          />
          <KpiBox
            title="Receivables" value={fmtFull(d.receivables.total)}
            trend={d.receivables.overdueCount > 0 ? `${fmtCompact(d.receivables.overdueTotal)} overdue` : "Healthy"} trendUp={d.receivables.overdueCount === 0}
            sub={`${d.receivables.count} open invoices`} to="/app/finance-invoices" critical={d.receivables.overdueCount > 0}
          />
          <KpiBox
            title="Payables" value={fmtFull(d.payables.total)}
            trend={d.payables.overdueCount > 0 ? `${fmtCompact(d.payables.overdueTotal)} overdue` : "Healthy"} trendUp={d.payables.overdueCount === 0}
            sub={`${d.payables.count} open bills`} to="/app/finance-purchases" critical={d.payables.overdueCount > 0}
          />
          <KpiBox
            title="Sales Confirmed" value={fmtFull(d.sales.acceptedValue)}
            trend={`${d.sales.acceptedCount} orders`} trendUp={true}
            sub={`${d.sales.count} total SOs`} to="/app/sales-orders"
          />
          <KpiBox
            title="Inventory Alerts" value={String(d.inventory.low + d.inventory.out)}
            trend={`${d.inventory.out} out`} trendUp={d.inventory.out === 0}
            sub={`${d.inventory.total} SKUs`} to="/app/forecast" critical={d.inventory.out > 0}
          />
          <KpiBox
            title="Attention" value={String(d.attentionCount)}
            trend={`${d.openTaskCount} total`} trendUp={d.attentionCount === 0}
            sub="Required actions" to="/app/tasks" critical={d.attentionCount > 0}
          />
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

          <div className="lg:col-span-2 space-y-8">
             {/* 3. BUSINESS PERFORMANCE OVERVIEW */}
             <div className="bg-card rounded-xl shadow-sm border border-border overflow-hidden">
                <div className="px-6 py-4 border-b border-border flex justify-between items-center bg-muted/50">
                  <h2 className="text-lg font-bold text-foreground">Business Performance</h2>
                  <div className="flex gap-2">
                    {["Sales", "Purchases", "Gross Profit", "Cash Flow"].map(tab => (
                      <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={`px-3 py-1 text-xs font-semibold rounded-md ${activeTab===tab?'bg-primary/15 text-primary':'text-muted-foreground hover:bg-muted'}`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="p-6">
                  <div className="flex gap-10">
                     <div>
                       <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider mb-1">{metrics.label}</p>
                       <p className="text-2xl font-bold text-foreground">{metrics.val}</p>
                     </div>
                     <div>
                       <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider mb-1">Status</p>
                       <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{metrics.growth}</p>
                     </div>
                  </div>
                </div>
             </div>

             {/* 5. SALES FUNNEL / ORDER PIPELINE */}
             <div className="bg-card rounded-xl shadow-sm border border-border overflow-hidden">
                <div className="px-6 py-4 border-b border-border flex justify-between items-center">
                  <h2 className="text-lg font-bold text-foreground">Sales Pipeline</h2>
                  <Link to="/app/sales-orders" className="text-xs font-semibold text-primary hover:opacity-80 flex items-center">View Pipeline <ChevronRight className="h-3 w-3 ml-1"/></Link>
                </div>
                <div className="p-6 overflow-x-auto">
                   <div className="flex items-center min-w-[600px]">
                      <FunnelStage title="Sales Order" count={d.sales.count} val={fmtCompact(d.sales.totalValue)} color="blue" />
                      <FunnelStage title="Confirmed" count={d.sales.acceptedCount} val={fmtCompact(d.sales.acceptedValue)} color="emerald" />
                      <FunnelStage title="Dispatch Ready" count={d.sales.dispatchReadyCount} val="Live" color="emerald" />
                      <FunnelStage title="Invoiced" count={d.receivables.count} val={fmtCompact(d.receivables.total)} color="emerald" last />
                   </div>
                </div>
             </div>

             {/* 6. RECEIVABLES & PAYABLES */}
             <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-card rounded-xl shadow-sm border border-border p-6">
                   <h3 className="text-base font-bold text-foreground mb-4 flex items-center"><Receipt className="h-4 w-4 mr-2 text-primary"/> Receivables</h3>
                   <div className="flex justify-between items-end mb-6">
                      <div>
                        <p className="text-xs text-muted-foreground font-semibold uppercase">Total Outstanding</p>
                        <p className="text-2xl font-bold text-foreground">{fmtFull(d.receivables.total)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-muted-foreground font-semibold uppercase">Overdue</p>
                        <p className={`text-lg font-bold ${d.receivables.overdueCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>{fmtFull(d.receivables.overdueTotal)}</p>
                      </div>
                   </div>

                   <p className="text-xs font-semibold text-muted-foreground mb-3">Top Overdue</p>
                   <div className="space-y-3">
                     {d.receivables.overdue.slice(0, 3).map((r, i) => (
                       <div key={i} className="flex justify-between text-sm">
                         <span className="text-foreground font-medium truncate max-w-[150px]">{d.debtorName(r.debtor_id)}</span>
                         <span className="text-red-600 dark:text-red-400 font-semibold">{fmtCompact(r.amount)}</span>
                       </div>
                     ))}
                     {d.receivables.overdueCount === 0 && <span className="text-sm text-muted-foreground">No overdue receivables!</span>}
                   </div>
                </div>

                <div className="bg-card rounded-xl shadow-sm border border-border p-6">
                   <h3 className="text-base font-bold text-foreground mb-4 flex items-center"><CreditCard className="h-4 w-4 mr-2 text-primary"/> Payables</h3>
                   <div className="flex justify-between items-end mb-6">
                      <div>
                        <p className="text-xs text-muted-foreground font-semibold uppercase">Total Outstanding</p>
                        <p className="text-2xl font-bold text-foreground">{fmtFull(d.payables.total)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-muted-foreground font-semibold uppercase">Overdue</p>
                        <p className={`text-lg font-bold ${d.payables.overdueCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>{fmtFull(d.payables.overdueTotal)}</p>
                      </div>
                   </div>

                   <p className="text-xs font-semibold text-muted-foreground mb-3">Top Due</p>
                   <div className="space-y-3">
                     {d.payables.overdue.slice(0, 3).map((p, i) => (
                       <div key={i} className="flex justify-between text-sm">
                         <span className="text-foreground font-medium truncate max-w-[150px]">{d.supplierName(p.supplier_id)}</span>
                         <span className="text-amber-600 dark:text-amber-400 font-semibold">{fmtCompact(p.amount)}</span>
                       </div>
                     ))}
                      {d.payables.overdueCount === 0 && <span className="text-sm text-muted-foreground">No overdue payables!</span>}
                   </div>
                </div>
             </div>

             {/* 7. INVENTORY INTELLIGENCE */}
             <div className="bg-card rounded-xl shadow-sm border border-border overflow-hidden">
                <div className="px-6 py-4 border-b border-border flex justify-between items-center bg-muted/50">
                  <h2 className="text-lg font-bold text-foreground">Inventory Intelligence</h2>
                  <Link to="/app/forecast" className="text-xs font-semibold text-primary hover:opacity-80 flex items-center">View Intelligence <ChevronRight className="h-3 w-3 ml-1"/></Link>
                </div>
                <div className="p-6">
                   <div className="flex gap-8 mb-6">
                     <div>
                       <p className="text-xs text-muted-foreground font-semibold uppercase mb-1">Value</p>
                       <p className="text-xl font-bold text-foreground">Not available</p>
                     </div>
                     <div>
                       <p className="text-xs text-muted-foreground font-semibold uppercase mb-1">Total SKUs</p>
                       <p className="text-xl font-bold text-foreground">{d.inventory.total}</p>
                     </div>
                     <div>
                       <p className="text-xs text-muted-foreground font-semibold uppercase mb-1">Low Stock</p>
                       <p className="text-xl font-bold text-amber-600 dark:text-amber-400">{d.inventory.low}</p>
                     </div>
                     <div>
                       <p className="text-xs text-muted-foreground font-semibold uppercase mb-1">Out of Stock</p>
                       <p className="text-xl font-bold text-red-600 dark:text-red-400">{d.inventory.out}</p>
                     </div>
                   </div>

                   <table className="w-full text-left border-collapse">
                     <thead>
                       <tr className="border-b border-border text-xs text-muted-foreground font-semibold uppercase">
                         <th className="pb-2 font-semibold">SKU / Product</th>
                         <th className="pb-2 font-semibold text-right">Stock</th>
                         <th className="pb-2 font-semibold text-right">Reorder</th>
                         <th className="pb-2 font-semibold text-center">Status</th>
                         <th className="pb-2 font-semibold text-right">Action</th>
                       </tr>
                     </thead>
                     <tbody className="text-sm">
                       {d.inventory.alerts.slice(0, 4).map(a => (
                         <tr key={a.id} className="border-b border-border hover:bg-muted/50">
                           <td className="py-3">
                             <div className="font-semibold text-foreground">{a.sku}</div>
                             <div className="text-xs text-muted-foreground truncate max-w-[200px]">{a.name}</div>
                           </td>
                           <td className="py-3 text-right font-mono font-medium text-foreground">{a.stock}</td>
                           <td className="py-3 text-right font-mono text-muted-foreground">{a.reorderLevel ?? '-'}</td>
                           <td className="py-3 text-center">
                             <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                               a.severity === 'critical' ? 'bg-red-500/15 text-red-600 dark:text-red-400' :
                               a.severity === 'attention' ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400' :
                               'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                             }`}>{a.status}</span>
                           </td>
                           <td className="py-3 text-right">
                             <button className="text-xs font-semibold text-primary hover:opacity-80">Reorder</button>
                           </td>
                         </tr>
                       ))}
                     </tbody>
                   </table>
                </div>
             </div>

             {/* 8. PROCUREMENT & 9. OPERATIONS (Split half/half) */}
             <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-card rounded-xl shadow-sm border border-border p-6">
                   <h3 className="text-base font-bold text-foreground mb-4 flex items-center"><Package className="h-4 w-4 mr-2 text-primary"/> Procurement</h3>
                   <div className="grid grid-cols-2 gap-4 mb-5">
                      <div className="bg-muted/50 p-3 rounded-lg border border-border">
                        <div className="text-2xl font-bold text-foreground">{d.procurement.count}</div>
                        <div className="text-[10px] text-muted-foreground font-semibold uppercase mt-1">Open POs</div>
                      </div>
                      <div className="bg-red-500/10 p-3 rounded-lg border border-red-500/25">
                        <div className="text-2xl font-bold text-red-600 dark:text-red-400">{d.procurement.delayedGrn}</div>
                        <div className="text-[10px] text-red-600 dark:text-red-400 font-semibold uppercase mt-1">Delayed POs</div>
                      </div>
                   </div>
                   <div className="space-y-3">
                      {d.procurement.pendingConfirmRows.map((p, i) => (
                        <div key={i} className="flex justify-between text-sm border-b border-border pb-2 last:border-0">
                          <div>
                            <span className="text-foreground font-semibold block">{p.doc_number ?? 'PO'}</span>
                            <span className="text-muted-foreground text-xs">{d.supplierName(p.supplier_id)}</span>
                          </div>
                          <div className="text-right">
                            <span className="text-amber-600 dark:text-amber-400 font-medium text-xs bg-amber-500/15 px-2 py-0.5 rounded">Awaiting</span>
                          </div>
                        </div>
                      ))}
                   </div>
                </div>

                <div className="bg-card rounded-xl shadow-sm border border-border p-6">
                   <h3 className="text-base font-bold text-foreground mb-4 flex items-center"><Box className="h-4 w-4 mr-2 text-primary"/> Operations Status</h3>
                   <div className="grid grid-cols-2 gap-4 mb-5">
                      <div className="bg-muted/50 p-3 rounded-lg border border-border">
                        <div className="text-2xl font-bold text-foreground">{d.sales.dispatchReadyCount}</div>
                        <div className="text-[10px] text-muted-foreground font-semibold uppercase mt-1">To Dispatch</div>
                      </div>
                      <div className="bg-muted/50 p-3 rounded-lg border border-border">
                        <div className="text-2xl font-bold text-foreground">{d.openTaskCount}</div>
                        <div className="text-[10px] text-muted-foreground font-semibold uppercase mt-1">Open Tasks</div>
                      </div>
                   </div>
                </div>
             </div>

          </div>

          <div className="space-y-8">
             {/* 4. CASH FLOW COMMAND — stays deep navy in both modes, readable in dark */}
             <div className="rounded-xl shadow-lg text-white dark:text-foreground overflow-hidden border bg-blue-900 border-blue-800 dark:bg-card dark:border-border">
                <div className="px-6 py-5 border-b border-blue-800 dark:border-border flex justify-between items-center">
                  <h2 className="text-lg font-bold flex items-center"><Wallet className="h-5 w-5 mr-2 opacity-80"/> Cash Flow Command</h2>
                </div>
                <div className="p-6">
                   <div className="mb-8">
                     <p className="text-blue-200 dark:text-muted-foreground text-xs font-semibold uppercase tracking-wider mb-1">Current Cash Position</p>
                     <p className="text-4xl font-bold">{fmtFull(d.availableCash)}</p>
                   </div>

                   <div className="grid grid-cols-2 gap-4 mb-8">
                     <div className="bg-blue-800/50 dark:bg-muted/50 border border-transparent dark:border-border p-4 rounded-lg">
                       <p className="text-emerald-400 text-xs font-semibold uppercase tracking-wider mb-1">Exp. Inflows</p>
                       <p className="text-xl font-bold">{fmtCompact(d.receivables.total)}</p>
                     </div>
                     <div className="bg-blue-800/50 dark:bg-muted/50 border border-transparent dark:border-border p-4 rounded-lg">
                       <p className="text-red-300 dark:text-red-400 text-xs font-semibold uppercase tracking-wider mb-1">Exp. Outflows</p>
                       <p className="text-xl font-bold">{fmtCompact(d.payables.total)}</p>
                     </div>
                   </div>

                   <Link to="/app/cash-flow" className="block w-full text-center py-3 bg-blue-800 hover:bg-blue-700 dark:bg-primary dark:hover:opacity-90 dark:text-primary-foreground rounded-lg text-sm font-semibold transition-colors">
                     View Cash Forecast →
                   </Link>
                </div>
             </div>

             {/* 10. LIVE BUSINESS INSIGHTS */}
             <div className="bg-card rounded-xl shadow-sm border border-border overflow-hidden relative">
                <div className="px-6 py-4 border-b border-border bg-muted/50">
                  <h2 className="text-lg font-bold text-foreground flex items-center">
                    <AlertCircle className="h-4 w-4 mr-2 text-primary"/> Command Insights
                  </h2>
                </div>
                <div className="p-0">
                  <div className="p-5 border-b border-border hover:bg-muted/50 transition-colors group cursor-pointer">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider bg-red-500/15 text-red-600 dark:text-red-400 px-2 py-0.5 rounded">High Priority</span>
                      <span className="text-xs font-bold text-foreground">Receivables Risk</span>
                    </div>
                    <p className="text-sm text-muted-foreground mb-3 leading-relaxed">
                      <strong className="text-foreground">{fmtFull(d.receivables.overdueTotal)}</strong> across {d.receivables.overdueCount} overdue invoices.
                    </p>
                    <Link to="/app/finance-invoices" className="text-xs font-semibold text-primary flex items-center opacity-80 group-hover:opacity-100">Review Receivables <ArrowRight className="h-3 w-3 ml-1"/></Link>
                  </div>

                  <div className="p-5 hover:bg-muted/50 transition-colors group cursor-pointer">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded">Warning</span>
                      <span className="text-xs font-bold text-foreground">Inventory Alert</span>
                    </div>
                    <p className="text-sm text-muted-foreground mb-3 leading-relaxed">
                      <strong className="text-foreground">{d.inventory.out} SKUs</strong> are currently out of stock.
                    </p>
                    <Link to="/app/forecast" className="text-xs font-semibold text-primary flex items-center opacity-80 group-hover:opacity-100">View Inventory <ArrowRight className="h-3 w-3 ml-1"/></Link>
                  </div>
                </div>
             </div>

             {/* 11. ACTION CENTRE PREVIEW */}
             <div className="bg-card rounded-xl shadow-sm border border-border overflow-hidden">
                <div className="px-6 py-4 border-b border-border flex justify-between items-center bg-muted/50">
                  <h2 className="text-lg font-bold text-foreground flex items-center">Requires Attention <span className="ml-2 bg-red-500/15 text-red-600 dark:text-red-400 text-xs font-bold px-2 py-0.5 rounded-full">{d.attentionCount}</span></h2>
                </div>
                <div className="p-0">
                   {d.priorities.slice(0, 5).map((p, i) => (
                     <Link to={p.to} key={p.id} className="block p-4 border-b border-border hover:bg-muted/50 transition-colors">
                        <div className="flex justify-between items-start mb-1">
                          <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${p.overdue ? 'bg-red-500/15 text-red-600 dark:text-red-400' : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'}`}>
                            {p.overdue ? 'HIGH' : 'MEDIUM'}
                          </span>
                          <span className="text-[10px] text-muted-foreground font-semibold uppercase">{p.area}</span>
                        </div>
                        <p className="text-sm font-semibold text-foreground mb-1 truncate">{p.item}</p>
                        <p className="text-xs text-muted-foreground mb-2 truncate">{p.nextStep}</p>
                        <div className="text-[10px] text-muted-foreground flex items-center">
                          <Users className="h-3 w-3 mr-1" /> {p.owner}
                        </div>
                     </Link>
                   ))}
                   <div className="p-4 bg-muted/50 text-center border-t border-border">
                     <Link to="/app/tasks" className="text-sm font-semibold text-primary hover:opacity-80">Open Action Centre →</Link>
                   </div>
                </div>
             </div>
          </div>
        </div>

        {/* 12. CROSS-FUNCTIONAL PRIORITIES (Full width table) */}
        <div className="bg-card rounded-xl shadow-sm border border-border overflow-hidden mt-8">
           <div className="px-6 py-4 border-b border-border flex justify-between items-center">
             <h2 className="text-lg font-bold text-foreground">Cross-Functional Priorities</h2>
             <div className="flex gap-2">
                <button className="text-xs font-semibold px-3 py-1.5 bg-muted text-muted-foreground rounded-md hover:bg-muted flex items-center"><Search className="h-3 w-3 mr-1"/> Filter</button>
             </div>
           </div>
           <PriorityTable
              rows={d.priorities.filter(r => {
                if (r.area === "Sales" && !canSales) return false;
                if (r.area === "Procurement" && !canProcurement) return false;
                if (r.area === "Warehouse" && !canWarehouse) return false;
                if (r.area === "Finance" && !canFinance) return false;
                if (r.area === "Checker" && !canChecker) return false;
                return true;
              })}
              loading={d.prioritiesLoading}
              limit={7}
            />
        </div>
      </div>
    </div>
  );
}

// Subcomponents

function KpiBox({ title, value, trend, sub, to, trendUp, critical = false }: any) {
  return (
    <Link to={to} className={`block bg-card p-4 rounded-xl border ${critical ? 'border-red-500/30 shadow-[0_0_0_1px_rgba(239,68,68,0.1)]' : 'border-border shadow-sm'} hover:border-primary hover:shadow-md transition-all group relative overflow-hidden`}>
      <h3 className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-2">{title}</h3>
      <div className="text-xl md:text-2xl font-bold text-foreground mb-2 truncate">{value}</div>
      <div className="flex items-center justify-between mt-auto">
        <span className={`text-xs font-semibold flex items-center ${trendUp ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
           {trendUp && trend.includes('%') ? <TrendingUp className="h-3 w-3 mr-1"/> : null}
           {trend}
        </span>
      </div>
      <p className="text-[10px] text-muted-foreground mt-1 truncate">{sub}</p>
    </Link>
  );
}

function FunnelStage({ title, count, val, color, last }: any) {
  const colors: Record<string, string> = {
    slate: "bg-muted border-border text-foreground",
    blue: "bg-blue-500/10 border-blue-500/25 text-blue-600 dark:text-blue-400",
    emerald: "bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400"
  };
  return (
    <div className="flex items-center">
      <div className={`flex flex-col items-center justify-center p-4 rounded-lg border w-32 ${colors[color]}`}>
        <span className="text-[10px] font-bold uppercase tracking-wider mb-2 opacity-80">{title}</span>
        <span className="text-xl font-bold mb-1">{count}</span>
        <span className="text-xs font-semibold opacity-75">{val}</span>
      </div>
      {!last && (
        <div className="w-8 flex items-center justify-center text-muted-foreground">
          <ArrowRight className="h-4 w-4" />
        </div>
      )}
    </div>
  );
}
