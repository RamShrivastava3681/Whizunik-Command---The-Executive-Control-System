/**
 * WhizUnik Command — Warehouse & Stock Pre-Check Component
 *
 * Suggests the optimal warehouse and detects insufficient stock before
 * order approval. Shows per-line stock status with shortage highlighted.
 */

import { useCallback } from "react";
import { Package, Warehouse, AlertTriangle, Truck, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSmartDefaults } from "@/hooks/useSmartDefaults";
import type { StockPreCheckResult } from "@/lib/smart-defaults";

type WarehouseStockCheckProps = {
  lines: Array<{ productId: string; sku?: string | null; name?: string; quantity: number }>;
  onWarehouseSelect?: (warehouseId: string) => void;
  className?: string;
};

export function WarehouseStockCheck({
  lines,
  onWarehouseSelect,
  className,
}: WarehouseStockCheckProps) {
  const [state, actions] = useSmartDefaults();

  const handleRunCheck = useCallback(() => {
    actions.runStockCheck(lines);
  }, [actions, lines]);

  const check = state.stockCheck;

  return (
    <div className={cn("overflow-hidden rounded-xl border border-border bg-card p-4 shadow-xs", className)}>
      <div className="flex items-center gap-2 mb-3">
        <Warehouse className="h-4 w-4 text-[#0067c2]" />
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Stock pre-check
        </span>
      </div>

      {!check && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={handleRunCheck}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:border-primary/40 hover:text-primary"
          >
            <Package className="h-3 w-3" /> Check stock availability
          </button>
          <p className="text-xs text-muted-foreground">
            Run a pre-check to confirm sufficient stock before approving this order.
          </p>
        </div>
      )}

      {check && (
        <div className="space-y-3">
          {/* Warehouse suggestion */}
          {check.warehouse ? (
            <WarehouseSuggestionRow warehouse={check.warehouse} onSelect={onWarehouseSelect} />
          ) : null}

          {/* Result banner */}
          <div
            className={cn(
              "rounded-lg border px-3 py-2 flex items-start gap-2",
              check.allSufficient
                ? "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d]"
                : "border-[#b91c1c] bg-[#fee2e2] text-[#b91c1c]",
            )}
          >
            {check.allSufficient ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">{check.reason}</p>
              {!check.allSufficient && (
                <p className="text-xs text-[#b91c1c]/80">
                  {check.totalShortageLines} line(s) short — replenish before approval
                </p>
              )}
            </div>
          </div>

          {/* Per-line stock table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-[#f1f5f9]">
                <tr>
                  <th className="px-3 py-1.5 text-left text-[10px] font-semibold text-muted-foreground uppercase">Item</th>
                  <th className="px-3 py-1.5 text-right text-[10px] font-semibold text-muted-foreground uppercase">Required</th>
                  <th className="px-3 py-1.5 text-right text-[10px] font-semibold text-muted-foreground uppercase">Available</th>
                  <th className="px-3 py-1.5 text-right text-[10px] font-semibold text-muted-foreground uppercase">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {check.lines.map((line) => (
                  <tr key={line.productId} className="hover:bg-muted/30">
                    <td className="px-3 py-2">
                      <div className="text-sm text-foreground">{line.name}</div>
                      {line.sku && (
                        <div className="text-[10px] text-muted-foreground font-mono">{line.sku}</div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right num">{line.required}</td>
                    <td className="px-3 py-2 text-right num">{line.available}</td>
                    <td className="px-3 py-2 text-right">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                          line.sufficient
                            ? "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d]"
                            : "border-[#b91c1c] bg-[#fee2e2] text-[#b91c1c]",
                        )}
                      >
                        {line.sufficient ? "Sufficient" : `Short ${line.shortage}`}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!check.allSufficient && (
            <button
              type="button"
              onClick={handleRunCheck}
              className="mt-2 inline-flex items-center gap-1 rounded-lg border border-border bg-transparent px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted/50"
            >
            <RefreshCwIcon /> Re-check
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// Inline refresh icon to avoid extra import
function RefreshCwIcon() {
  return (
    <svg
      className="h-3 w-3"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
      />
    </svg>
  );
}

function WarehouseSuggestionRow({
  warehouse,
  onSelect,
}: {
  warehouse: { warehouseId: string | null; warehouseName: string | null; reason: string };
  onSelect?: (id: string) => void;
}) {
  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-[#e9f3fe]">
      <Truck className="h-3.5 w-3.5 text-[#0067c2]" />
      <div className="min-w-0">
        <p className="text-xs font-medium text-[#0067c2]">{warehouse.warehouseName}</p>
        <p className="text-[10px] text-muted-foreground">{warehouse.reason}</p>
      </div>
      {onSelect && warehouse.warehouseId ? (
        <button
          type="button"
          onClick={() => onSelect(warehouse.warehouseId!)}
          className="text-[10px] font-semibold text-[#0067c2] hover:underline px-2"
        >
          Use this warehouse
        </button>
      ) : null}
    </div>
  );
}
