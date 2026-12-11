/**
 * WhizUnik Command — Tax Jurisdiction Banner
 *
 * Displays CGST/SGST vs IGST determination based on supplier state and
 * place of supply. Green = intra-state (CGST+SGST), Amber = inter-state
 * (IGST). Explains why in plain language.
 */

import { useCallback } from "react";
import { MapPin, Truck, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSmartDefaults } from "@/hooks/useSmartDefaults";

type TaxJurisdictionBannerProps = {
  supplierState: string | null;
  placeOfSupply: string | null;
  gstRate?: number | null;
  className?: string;
  onChangeSupplierState?: (v: string | null) => void;
  onChangePlaceOfSupply?: (v: string | null) => void;
};

export function TaxJurisdictionBanner({
  supplierState,
  placeOfSupply,
  gstRate,
  className,
  onChangeSupplierState,
  onChangePlaceOfSupply,
}: TaxJurisdictionBannerProps) {
  const [state, actions] = useSmartDefaults();

  const handleSupplierStateChange = useCallback(
    (v: string | null) => {
      actions.setSupplierState(v);
      onChangeSupplierState?.(v);
    },
    [actions, onChangeSupplierState],
  );

  const handlePlaceOfSupplyChange = useCallback(
    (v: string | null) => {
      actions.setPlaceOfSupply(v);
      onChangePlaceOfSupply?.(v);
    },
    [actions, onChangePlaceOfSupply],
  );

  // Recompute when inputs change externally
  // (the hook's recomputeTax runs on its own state; we mirror externally)
  const intraState =
    supplierState && placeOfSupply
      ? String(supplierState).trim().toLowerCase() === String(placeOfSupply).trim().toLowerCase()
      : null;

  const tone = intraState === true ? "success" : intraState === false ? "attention" : "neutral";
  const toneCls =
    tone === "success"
      ? "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d]"
      : tone === "attention"
        ? "border-[#fde68a] bg-[#fef3c7] text-[#b45309]"
        : "border-border bg-[#f1f5f9] text-[#475569]";

  const label = intraState === true ? "Intra-state supply" : intraState === false ? "Inter-state supply" : "Not determined";
  const detail =
    intraState === true
      ? "CGST + SGST apply — supplier and customer in the same state"
      : intraState === false
        ? "IGST applies — supplier and customer in different states"
        : "Set supplier state and place of supply to determine tax type";

  return (
    <div className={cn("rounded-lg border px-3 py-3 flex items-start gap-3", toneCls, className)}>
      {tone === "success" ? (
        <MapPin className="h-4 w-4 shrink-0 text-[#15803d]" />
      ) : tone === "attention" ? (
        <Truck className="h-4 w-4 shrink-0 text-[#b45309]" />
      ) : (
        <AlertTriangle className="h-4 w-4 shrink-0 text-[#64748b]" />
      )}
      <div className="min-w-0">
        <div className="flex items-baseline gap-1.5">
          <span className="text-sm font-semibold text-foreground">{label}</span>
          {gstRate != null && (
            <span className="text-[10px] border border-current/30 px-1.5 py-0 rounded text-[10px] font-semibold">{gstRate}%</span>
          )}
        </div>
        <p className="text-xs text-foreground">{detail}</p>
        {tone === "neutral" && (
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              placeholder="Supplier state"
              value={supplierState ?? ""}
              onChange={(e) => handleSupplierStateChange(e.target.value || null)}
              className="border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:border-[#0067c2] w-32"
            />
            <input
              type="text"
              placeholder="Customer state"
              value={placeOfSupply ?? ""}
              onChange={(e) => handlePlaceOfSupplyChange(e.target.value || null)}
              className="border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:border-[#0067c2] w-32"
            />
          </div>
        )}
      </div>
    </div>
  );
}
