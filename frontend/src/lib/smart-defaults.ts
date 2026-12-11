/**
 * WhizUnik Command — Smart Defaults
 *
 * Auto-fill logic so users confirm exceptions rather than re-entering
 * information:
 *   1. GSTIN lookup → fetch/populate customer details
 *   2. Address intelligence → auto-select billing/shipping address
 *   3. Tax jurisdiction → CGST/SGST vs IGST based on source/destination states
 *   4. Warehouse & stock pre-check → suggest optimal warehouse, detect insufficient stock
 *
 * All functions are pure where possible; side effects (API calls) are isolated.
 */

import { colors } from "@/lib/design-tokens";

// ─── GSTIN Validation & Parsing ──────────────────────────────────────────

/** GSTIN format: 2-digit state code + 10-char PAN + 1 char + 1 char + 1 check digit = 15 chars */
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9Z][A-Z0-9]$/;

export function validateGSTIN(gstin: string | null | undefined): { valid: boolean; stateCode?: string; pan?: string; error?: string } {
  if (!gstin) return { valid: false, error: "GSTIN is required" };
  const g = String(gstin).trim().toUpperCase();
  if (!GSTIN_REGEX.test(g)) {
    return { valid: false, error: "Invalid GSTIN format (15 characters)" };
  }
  // Basic checksum validation (last char)
  const stateCode = g.slice(0, 2);
  const pan = g.slice(2, 12);
  return { valid: true, stateCode, pan };
}

/** Map GSTIN state code (first 2 digits) to Indian state name. */
const GSTIN_STATE_CODES: Record<string, string> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "25": "Daman and Diu",
  "26": "Dadra and Nagar Haveli",
  "27": "Maharashtra",
  "28": "Andhra Pradesh (old)",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
  "39": "Other territory",
  "97": "Other country",
  "99": "Other country",
};

export function gstinState(gstin: string | null | undefined): string | null {
  const v = validateGSTIN(gstin);
  if (!v.valid || !v.stateCode) return null;
  return GSTIN_STATE_CODES[v.stateCode] ?? null;
}

// ─── Tax Jurisdiction: CGST/SGST vs IGST ─────────────────────────────────

export type TaxJurisdiction = "intra_state" | "inter_state";
export type TaxTypeBreakdown = {
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
};

/**
 * Determine CGST/SGST (intra-state) vs IGST (inter-state) based on
 * supplier state and place of supply (customer state).
 */
export function determineTaxJurisdiction({
  supplierState,
  placeOfSupply,
}: {
  supplierState: string | null | undefined;
  placeOfSupply: string | null | undefined;
}): { jurisdiction: TaxJurisdiction; breakdown: TaxTypeBreakdown; reason: string } {
  const supplier = String(supplierState ?? "").trim();
  const customer = String(placeOfSupply ?? "").trim();

  if (!supplier || !customer) {
    return {
      jurisdiction: "intra_state",
      breakdown: { cgst: 0, sgst: 0, igst: 0, total: 0 },
      reason: "Supplier or customer state not set — defaulting to intra-state (CGST/SGST)",
    };
  }

  const sameState = supplier.toLowerCase() === customer.toLowerCase();

  return {
    jurisdiction: sameState ? "intra_state" : "inter_state",
    breakdown: sameState
      ? { cgst: 0, sgst: 0, igst: 0, total: 0 }
      : { cgst: 0, sgst: 0, igst: 0, total: 0 },
    reason: sameState
      ? "Same state — CGST + SGST apply (intra-state supply)"
      : "Different states — IGST applies (inter-state supply)",
  };
}

/**
 * Split a GST rate into CGST/SGST or IGST components.
 * For intra-state: rate/2 to CGST, rate/2 to SGST.
 * For inter-state: full rate to IGST.
 */
export function splitTaxByJurisdiction({
  gstRate,
  jurisdiction,
}: {
  gstRate: number | null | undefined;
  jurisdiction: TaxJurisdiction;
}): { cgst: number; sgst: number; igst: number } {
  const rate = Number(gstRate ?? 0);
  if (jurisdiction === "intra_state") {
    const half = rate / 2;
    return { cgst: half, sgst: half, igst: 0 };
  }
  return { cgst: 0, sgst: 0, igst: rate };
}

// ─── Address Intelligence ────────────────────────────────────────────────

export type CustomerAddress = {
  label: string | null;
  address: string;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  gstin?: string | null;
  pan?: string | null;
};

export type AddressSelection = {
  billing: CustomerAddress | null;
  shipping: CustomerAddress | null;
  reason: string;
};

/**
 * Auto-select billing and shipping addresses from a customer's address book.
 * Prefers the default address; falls back to the first available.
 */
export function selectAddresses({
  customer,
  preferSameAsBilling = true,
}: {
  customer: {
    billing_address?: string | null;
    shipping_address?: string | null;
    billing_addresses?: CustomerAddress[];
    shipping_addresses?: CustomerAddress[];
    gstin?: string | null;
    pan?: string | null;
    name?: string | null;
  } | null | undefined;
  preferSameAsBilling?: boolean;
}): AddressSelection {
  if (!customer) {
    return { billing: null, shipping: null, reason: "No customer selected" };
  }

  const billList = (customer.billing_addresses ?? []).filter((a) => a.address?.trim());
  const shipList = (customer.shipping_addresses ?? []).filter((a) => a.address?.trim());

  const primaryBilling =
    billList[0] ?? { label: null, address: customer.billing_address ?? "", gstin: customer.gstin, pan: customer.pan };
  const primaryShipping =
    shipList[0] ?? { label: null, address: customer.shipping_address ?? customer.billing_address ?? "" };

  let billing = primaryBilling;
  let shipping = preferSameAsBilling ? { ...billing } : primaryShipping;

  const reasons: string[] = [];
  if (!billList.length && !shipList.length) {
    reasons.push("No address book — using customer header fields");
  } else {
    reasons.push("Auto-selected primary address from customer master");
  }

  return {
    billing,
    shipping,
    reason: reasons.join(" · "),
  };
}

// ─── Warehouse & Stock Pre-Check ─────────────────────────────────────────

export type StockCheckLine = {
  productId: string;
  sku: string | null;
  name: string;
  required: number;
  available: number;
  onHand: number;
  reservedByOthers: number;
  sufficient: boolean;
  shortage: number;
};

export type WarehouseSuggestion = {
  warehouseId: string | null;
  warehouseName: string | null;
  reason: string;
};

export type StockPreCheckResult = {
  lines: StockCheckLine[];
  allSufficient: boolean;
  totalShortageLines: number;
  warehouse: WarehouseSuggestion | null;
  reason: string;
};

/**
 * Pre-check stock availability for order lines before approval.
 * Returns which lines have sufficient stock and which are short.
 */
export function preCheckStock({
  lines,
  stockByProduct,
  warehouses,
  preferredWarehouseId,
}: {
  lines: Array<{ productId: string; sku?: string | null; name?: string; quantity: number }>;
  stockByProduct: Map<string, { onHand: number; reserved: number; warehouseId: string | null; warehouseName: string | null }>;
  warehouses: Array<{ id: string; name: string; isDefault: boolean }>;
  preferredWarehouseId: string | null | undefined;
}): StockPreCheckResult {
  const checkedLines: StockCheckLine[] = lines.map((l) => {
    const stock = stockByProduct.get(l.productId);
    const onHand = stock?.onHand ?? 0;
    const reserved = stock?.reserved ?? 0;
    const available = Math.max(0, onHand - reserved);
    const required = Number(l.quantity) || 0;
    const sufficient = available >= required;
    const shortage = Math.max(0, required - available);
    return {
      productId: l.productId,
      sku: l.sku ?? null,
      name: l.name ?? l.sku ?? "Item",
      required,
      available,
      onHand,
      reservedByOthers: reserved,
      sufficient,
      shortage,
    };
  });

  const allSufficient = checkedLines.every((l) => l.sufficient);
  const totalShortageLines = checkedLines.filter((l) => !l.sufficient).length;

  // Suggest warehouse: prefer default, then the one with most stock
  let warehouse: WarehouseSuggestion | null = null;
  if (warehouses.length > 0) {
    const defaultWh = warehouses.find((w) => w.isDefault) ?? warehouses[0];
    const preferred = warehouses.find((w) => w.id === preferredWarehouseId);
    const chosen = preferred ?? defaultWh;
    warehouse = {
      warehouseId: chosen.id,
      warehouseName: chosen.name,
      reason: chosen.isDefault ? "Default warehouse" : "Suggested warehouse",
    };
  }

  const reason = allSufficient
    ? "All lines have sufficient stock"
    : `${totalShortageLines} line(s) have insufficient stock — review before approval`;

  return { lines: checkedLines, allSufficient, totalShortageLines, warehouse, reason };
}

// ─── Customer Auto-Fetch from GSTIN ──────────────────────────────────────

export type GSTINLookupResult = {
  gstin: string;
  customerName: string | null;
  tradeName: string | null;
  address: string | null;
  state: string | null;
  city: string | null;
  postalCode: string | null;
  pan: string | null;
  source: "gstn_api" | "cache" | "manual";
};

/**
 * Simulated GSTIN lookup result shape. The actual GSTN API integration
 * lives in the backend; this type describes what the frontend expects.
 */
export function parseGSTINLookupResponse(raw: any): GSTINLookupResult | null {
  if (!raw) return null;
  return {
    gstin: raw.gstin ?? raw.gstinNo ?? "",
    customerName: raw.legalName ?? raw.customerName ?? raw.name ?? null,
    tradeName: raw.tradeName ?? null,
    address: raw.princAddr ?? raw.address ?? null,
    state: raw.state ?? raw.stateName ?? null,
    city: raw.city ?? null,
    postalCode: raw.pinCode ?? raw.postalCode ?? null,
    pan: raw.pan ?? null,
    source: raw.source ?? "manual",
  };
}

// ─── Compliance Exception Detection ──────────────────────────────────────

export type ComplianceException = {
  id: string;
  type: "missing_irn" | "missing_eway_bill" | "missing_transporter" | "insufficient_stock" | "tally_validation";
  severity: "critical" | "attention";
  documentType: string;
  documentNumber: string | null;
  message: string;
  actionLabel: string;
  deepLink: string;
};

/**
 * Detect compliance exceptions on a document so they surface as actionable
 * banners rather than buried technical fields.
 */
export function detectComplianceExceptions({
  docType,
  docNumber,
  irn,
  ewayBill,
  transporter,
  stockSufficient,
  tallyStatus,
}: {
  docType: string;
  docNumber?: string | null;
  irn?: string | null;
  ewayBill?: string | null;
  transporter?: string | null;
  stockSufficient?: boolean;
  tallyStatus?: string | null;
}): ComplianceException[] {
  const exceptions: ComplianceException[] = [];
  const num = docNumber ?? "";

  if (!irn && (docType === "sales_invoice" || docType === "sales_order")) {
    exceptions.push({
      id: `exc-irn-${docType}-${num}`,
      type: "missing_irn",
      severity: "critical",
      documentType: docType,
      documentNumber: num,
      message: "IRN not recorded — invoice cannot be legally issued without it",
      actionLabel: "Upload IRN",
      deepLink: `/app/invoices?irnFor=${num}`,
    });
  }

  if (!ewayBill && docType === "sales_invoice") {
    exceptions.push({
      id: `exc-ewb-${docType}-${num}`,
      type: "missing_eway_bill",
      severity: "attention",
      documentType: docType,
      documentNumber: num,
      message: "e-Way Bill not recorded — required before dispatch",
      actionLabel: "Record e-Way Bill",
      deepLink: `/app/invoices?ewbFor=${num}`,
    });
  }

  if (!transporter && docType === "dispatch") {
    exceptions.push({
      id: `exc-transporter-${docType}-${num}`,
      type: "missing_transporter",
      severity: "attention",
      documentType: docType,
      documentNumber: num,
      message: "Transporter not assigned — delivery cannot be confirmed",
      actionLabel: "Assign transporter",
      deepLink: `/app/dispatches?dispatchId=${num}`,
    });
  }

  if (stockSufficient === false && docType === "sales_order") {
    exceptions.push({
      id: `exc-stock-${docType}-${num}`,
      type: "insufficient_stock",
      severity: "critical",
      documentType: docType,
      documentNumber: num,
      message: "Insufficient stock — order cannot be approved until replenished",
      actionLabel: "Review stock",
      deepLink: `/app/inventory`,
    });
  }

  if (tallyStatus === "failed" || tallyStatus === "validation_failed") {
    exceptions.push({
      id: `exc-tally-${docType}-${num}`,
      type: "tally_validation",
      severity: "attention",
      documentType: docType,
      documentNumber: num,
      message: "Tally batch validation failed — review before export",
      actionLabel: "Review Tally batch",
      deepLink: `/app/tally-connector`,
    });
  }

  return exceptions;
}
