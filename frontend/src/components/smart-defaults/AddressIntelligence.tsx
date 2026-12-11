/**
 * WhizUnik Command — Address Intelligence Component
 *
 * Auto-selects billing and shipping addresses from the customer master.
 * Shows the selected addresses with an option to override. One primary
 * action to apply the auto-selected addresses to the form.
 */

import { useCallback } from "react";
import { MapPin, Building, Truck, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSmartDefaults } from "@/hooks/useSmartDefaults";
import type { CustomerAddress } from "@/lib/smart-defaults";

type AddressIntelligenceProps = {
  customer: {
    name?: string | null;
    billing_address?: string | null;
    shipping_address?: string | null;
    billing_addresses?: CustomerAddress[];
    shipping_addresses?: CustomerAddress[];
    gstin?: string | null;
    pan?: string | null;
  } | null | undefined;
  onApply: (selection: { billing: CustomerAddress | null; shipping: CustomerAddress | null }) => void;
  className?: string;
};

export function AddressIntelligence({
  customer,
  onApply,
  className,
}: AddressIntelligenceProps) {
  const [state, actions] = useSmartDefaults({ customer });

  const handleApply = useCallback(() => {
    onApply({ billing: state.billingAddress, shipping: state.shippingAddress });
  }, [onApply, state.billingAddress, state.shippingAddress]);

  const handleReset = useCallback(() => {
    actions.reset();
  }, [actions]);

  const hasCustomer = Boolean(customer);
  const hasAddresses = Boolean(state.billingAddress || state.shippingAddress);

  if (!hasCustomer) {
    return (
      <div className={cn("rounded-lg border border-border bg-muted/50 p-4", className)}>
        <p className="text-xs text-muted-foreground">
          Select a customer to auto-fill billing &amp; shipping addresses.
        </p>
      </div>
    );
  }

  return (
    <div className={cn("overflow-hidden rounded-xl border border-border bg-card p-4 shadow-xs", className)}>
      <div className="flex items-center gap-2 mb-3">
        <MapPin className="h-4 w-4 text-[#0067c2]" />
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Address intelligence
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <div className="flex items-center gap-1">
            <Building className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-xs font-medium text-foreground">Billing address</span>
          </div>
          <div className="rounded-lg border px-3 py-2 text-sm">
            <p className="text-sm text-foreground">{state.billingAddress?.address ?? "Not available"}</p>
            {state.billingAddress?.city || state.billingAddress?.state && (
              <p className="text-[10px] text-muted-foreground">
                {state.billingAddress.city}{state.billingAddress.city && state.billingAddress.state ? ", " : ""}{state.billingAddress.state}
              </p>
            )}
            {state.billingAddress?.postalCode && (
              <p className="text-[10px] text-muted-foreground">{state.billingAddress.postalCode}</p>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-1">
            <Truck className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-xs font-medium text-foreground">Shipping address</span>
          </div>
          <div className="rounded-lg border px-3 py-2 text-sm">
            <p className="text-sm text-foreground">{state.shippingAddress?.address ?? "Not available"}</p>
            {state.shippingAddress?.city || state.shippingAddress?.state && (
              <p className="text-[10px] text-muted-foreground">
                {state.shippingAddress.city}{state.shippingAddress.city && state.shippingAddress.state ? ", " : ""}{state.shippingAddress.state}
              </p>
            )}
            {state.shippingAddress?.postalCode && (
              <p className="text-[10px] text-muted-foreground">{state.shippingAddress.postalCode}</p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-border">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
          {state.addressReason}
        </p>
        <button
          type="button"
          onClick={handleApply}
          disabled={!hasAddresses}
          className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:border-primary/40 hover:text-primary disabled:opacity-50 disabled:text-muted-foreground"
        >
          Apply to form <ChevronRight className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={handleReset}
          className="ml-2 inline-flex items-center gap-1 rounded-lg border border-border bg-transparent px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted/50"
        >
          Clear
        </button>
      </div>
    </div>
  );
}
