/**
 * WhizUnik Command — useSmartDefaults Hook
 *
 * Orchestrates smart defaults across forms:
 *   - GSTIN lookup → auto-populate customer details
 *   - Address intelligence → auto-select billing/shipping
 *   - Tax jurisdiction → CGST/SGST vs IGST
 *   - Warehouse & stock pre-check
 *
 * Returns setter functions so form components remain in control of their
 * own state — this hook only suggests, never overwrites without consent.
 */

import { useState, useCallback, useMemo } from "react";
import {
  validateGSTIN,
  gstinState,
  determineTaxJurisdiction,
  splitTaxByJurisdiction,
  selectAddresses,
  preCheckStock,
  parseGSTINLookupResponse,
  type GSTINLookupResult,
  type StockPreCheckResult,
  type TaxJurisdiction,
  type CustomerAddress,
} from "@/lib/smart-defaults";
import api from "@/lib/api-client";

export type SmartDefaultsState = {
  gstin: string;
  gstinValid: boolean;
  gstinError: string | null;
  gstinLookup: GSTINLookupResult | null;
  gstinLookupLoading: boolean;
  supplierState: string | null;
  placeOfSupply: string | null;
  taxJurisdiction: TaxJurisdiction | null;
  taxReason: string;
  billingAddress: CustomerAddress | null;
  shippingAddress: CustomerAddress | null;
  addressReason: string;
  stockCheck: StockPreCheckResult | null;
  stockCheckLoading: boolean;
};

export type SmartDefaultsActions = {
  setGSTIN: (value: string) => void;
  setSupplierState: (value: string | null) => void;
  setPlaceOfSupply: (value: string | null) => void;
  runGSTINLookup: () => Promise<void>;
  applyCustomerFromGSTIN: (result: GSTINLookupResult) => void;
  selectCustomerAddresses: (customer: any) => void;
  runStockCheck: (lines: Array<{ productId: string; sku?: string | null; name?: string; quantity: number }>) => Promise<void>;
  reset: () => void;
};

export function useSmartDefaults(
  opts?: {
    customer?: any;
    warehouses?: Array<{ id: string; name: string; isDefault: boolean }>;
    preferredWarehouseId?: string | null;
    onGSTINLookup?: (gstin: string) => Promise<GSTINLookupResult | null>;
  },
): [SmartDefaultsState, SmartDefaultsActions] {
  const {
    customer: initialCustomer,
    warehouses = [],
    preferredWarehouseId = null,
    onGSTINLookup,
  } = opts ?? {};

  const [state, setState] = useState<SmartDefaultsState>({
    gstin: "",
    gstinValid: false,
    gstinError: null,
    gstinLookup: null,
    gstinLookupLoading: false,
    supplierState: null,
    placeOfSupply: null,
    taxJurisdiction: null,
    taxReason: "",
    billingAddress: null,
    shippingAddress: null,
    addressReason: "",
    stockCheck: null,
    stockCheckLoading: false,
  });

  // GSTIN change → re-validate, clear old lookup
  const setGSTIN = useCallback((value: string) => {
    setState((s) => {
      const v = validateGSTIN(value);
      return {
        ...s,
        gstin: value,
        gstinLookup: null,
        gstinError: v.valid ? null : (v.error ?? "Invalid GSTIN"),
        gstinValid: v.valid,
      };
    });
  }, []);

  // Run GSTIN lookup (calls GSTN API or cached lookup)
  const runGSTINLookup = useCallback(async () => {
    if (!state.gstinValid) return;
    setState((s) => ({ ...s, gstinLookupLoading: true, gstinError: null }));
    try {
      let result: GSTINLookupResult | null = null;
      if (onGSTINLookup) {
        result = await onGSTINLookup(state.gstin);
      } else {
        // Best-effort backend lookup (endpoint may not exist yet — graceful)
        try {
          const raw = await api.get(`/gstin-lookup?gstin=${encodeURIComponent(state.gstin)}`);
          result = parseGSTINLookupResponse(raw);
        } catch {
          result = null;
        }
      }
      setState((s) => ({ ...s, gstinLookup: result, gstinLookupLoading: false }));
    } catch {
      setState((s) => ({ ...s, gstinLookupLoading: false, gstinLookup: null }));
    }
  }, [state.gstinValid, state.gstin, onGSTINLookup]);

  // Apply lookup result to customer fields (caller decides what to overwrite)
  const applyCustomerFromGSTIN = useCallback((result: GSTINLookupResult) => {
    setState((s) => ({ ...s, gstinLookup: result }));
  }, []);

  // Supplier / place of supply change → recompute tax jurisdiction
  const setSupplierState = useCallback((value: string | null) => {
    setState((s) => ({ ...s, supplierState: value }));
    recomputeTax();
  }, []);

  const setPlaceOfSupply = useCallback((value: string | null) => {
    setState((s) => ({ ...s, placeOfSupply: value }));
    recomputeTax();
  }, []);

  const recomputeTax = useCallback(() => {
    setState((s) => {
      const det = determineTaxJurisdiction({
        supplierState: s.supplierState,
        placeOfSupply: s.placeOfSupply,
      });
      return { ...s, taxJurisdiction: det.jurisdiction, taxReason: det.reason };
    });
  }, []);

  // Address intelligence from customer master
  const selectCustomerAddresses = useCallback((customer: any) => {
    setState((s) => {
      const sel = selectAddresses({ customer, preferSameAsBilling: true });
      return {
        ...s,
        billingAddress: sel.billing,
        shippingAddress: sel.shipping,
        addressReason: sel.reason,
      };
    });
  }, []);

  // Stock pre-check
  const runStockCheck = useCallback(
    async (lines: Array<{ productId: string; sku?: string | null; name?: string; quantity: number }>) => {
      setState((s) => ({ ...s, stockCheckLoading: true }));
      try {
        // Fetch live stock from backend
        const stockResp = await api.stockSummary.list();
        const stockByProduct = new Map(
          (stockResp as any[]).map((s: any) => [
            s.productId,
            {
              onHand: Number(s.totalCompanyStock ?? 0),
              reserved: 0,
              warehouseId: null,
              warehouseName: null,
            },
          ]),
        );
        const result = preCheckStock({
          lines,
          stockByProduct,
          warehouses,
          preferredWarehouseId,
        });
        setState((s) => ({ ...s, stockCheck: result, stockCheckLoading: false }));
      } catch {
        setState((s) => ({ ...s, stockCheckLoading: false }));
      }
    },
    [warehouses, preferredWarehouseId],
  );

  const reset = useCallback(() => {
    setState({
      gstin: "",
      gstinValid: false,
      gstinError: null,
      gstinLookup: null,
      gstinLookupLoading: false,
      supplierState: null,
      placeOfSupply: null,
      taxJurisdiction: null,
      taxReason: "",
      billingAddress: null,
      shippingAddress: null,
      addressReason: "",
      stockCheck: null,
      stockCheckLoading: false,
    });
  }, []);

  // Auto-init: if a customer is provided, select addresses
  useMemo(() => {
    if (initialCustomer) {
      const sel = selectAddresses({ customer: initialCustomer, preferSameAsBilling: true });
      setState((s) => ({
        ...s,
        billingAddress: sel.billing,
        shippingAddress: sel.shipping,
        addressReason: sel.reason,
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCustomer]);

  const actions: SmartDefaultsActions = {
    setGSTIN,
    setSupplierState,
    setPlaceOfSupply,
    runGSTINLookup,
    applyCustomerFromGSTIN,
    selectCustomerAddresses,
    runStockCheck,
    reset,
  };

  return [state, actions];
}
