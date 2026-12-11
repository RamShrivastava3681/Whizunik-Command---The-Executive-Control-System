export { GSTINLookup } from "./GSTINLookup";
export { AddressIntelligence } from "./AddressIntelligence";
export { TaxJurisdictionBanner } from "./TaxJurisdictionBanner";
export { WarehouseStockCheck } from "./WarehouseStockCheck";
export { ComplianceExceptionBanner } from "./ComplianceExceptionBanner";

// Re-export core logic for consumers
export {
  validateGSTIN,
  gstinState,
  determineTaxJurisdiction,
  splitTaxByJurisdiction,
  selectAddresses,
  preCheckStock,
  parseGSTINLookupResponse,
  detectComplianceExceptions,
  type GSTINLookupResult,
  type StockPreCheckResult,
  type TaxJurisdiction,
  type ComplianceException,
  type CustomerAddress,
} from "@/lib/smart-defaults";
