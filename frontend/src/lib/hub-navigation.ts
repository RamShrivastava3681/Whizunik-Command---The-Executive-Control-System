import {
  LayoutDashboard,
  ShoppingBag,
  ShoppingCart,
  Truck,
  SlidersHorizontal,
  Factory,
  type LucideIcon,
} from "lucide-react";

export type HubAreaId = "command" | "sell" | "buy" | "move" | "control" | "make";

export interface HubSubLink {
  label: string;
  to: string;
  /** Exact prefixes that highlight this sub-link. */
  matchPrefixes?: string[];
}

export interface HubAreaConfig {
  id: HubAreaId;
  label: string;
  icon: LucideIcon;
  to: string;
  /** Route prefixes owned by this area (used to keep the sidebar active item highlighted). */
  matchPrefixes: string[];
}

export const HUB_AREAS: HubAreaConfig[] = [
  {
    id: "command",
    label: "Command Centre",
    icon: LayoutDashboard,
    to: "/app/dashboard",
    matchPrefixes: [
      "/app/dashboard",
      "/app/tasks",
      "/app/alerts",
      "/app/workspace",
      "/app/checker",
    ],
  },
  {
    id: "sell",
    label: "Sell",
    icon: ShoppingBag,
    to: "/app/sales-workbench",
    matchPrefixes: [
      "/app/sales-workbench",
      "/app/debtors",
      "/app/crm",
      "/app/proformas",
      "/app/sales-orders",
      "/app/invoices",
      "/app/invoice-preview",
      "/app/notes",
      "/app/note-preview",
      "/app/credit-debit-notes-workbench",
      "/app/naughty-list",
      "/app/finance-sales-orders",
      "/app/finance-invoices",
      "/app/finance-proformas",
    ],
  },
  {
    id: "buy",
    label: "Buy",
    icon: ShoppingCart,
    to: "/app/procurement-workbench",
    matchPrefixes: [
      "/app/procurement-workbench",
      "/app/suppliers",
      "/app/vendors",
      "/app/purchase-orders",
      "/app/grn",
      "/app/purchases",
      "/app/advances",
      "/app/finance-purchases",
    ],
  },
  {
    id: "move",
    label: "Move",
    icon: Truck,
    to: "/app/warehouse-workbench",
    matchPrefixes: [
      "/app/warehouse-workbench",
      "/app/inventory",
      "/app/products",
      "/app/warehouse",
      "/app/forecast",
      "/app/stock-allocation",
      "/app/sample-distribution",
      "/app/dispatches",
      "/app/finance-dispatches",
      "/app/challan",
      "/app/marketplace",
      "/app/amazon-",
      "/app/flipkart-dashboard",
      "/app/myntra-dashboard",
      "/app/ajio-dashboard",
      "/app/shopify-dashboard",
    ],
  },
  {
    id: "control",
    label: "Control",
    icon: SlidersHorizontal,
    to: "/app/finance-workbench",
    matchPrefixes: [
      "/app/finance-workbench",
      "/app/cash-flow",
      "/app/queue",
      "/app/bulk-payments",
      "/app/accounting",
      "/app/balance-sheet",
      "/app/expenses",
      "/app/tally-connector",
      "/app/reporting",
      "/app/reports",
      "/app/requests",
      "/app/admin",
      "/app/reminders",
      "/app/template",
      "/app/settings",
      "/app/profile",
      "/app/marketplace-month-end",
      "/app/tally-auto-batches",
      "/app/guided-workflow",
    ],
  },
  {
    id: "make",
    label: "Factory",
    icon: Factory,
    to: "/app/manufacturing",
    matchPrefixes: [
      "/app/manufacturing",
      "/app/work-orders",
      "/app/boms",
      "/app/work-centers",
      "/app/routings",
      "/app/material-issues",
      "/app/production-receipts",
      "/app/mrp-plan",
    ],
  },
];

function roleFlags(roles: string[]) {
  const isAdmin = roles.includes("factor_admin") || roles.includes("super_admin");
  const isChecker = roles.includes("checker");
  const isTreasury = roles.includes("treasury");
  const isOperations = roles.includes("operations");
  const isSalesRep = roles.includes("sales_rep");
  const isReportingManager = roles.includes("reporting_manager");
  return { isAdmin, isChecker, isTreasury, isOperations, isSalesRep, isReportingManager };
}

/**
 * Returns the subset of areas visible to the current role.
 */
export function buildFiveAreaNav(roles: string[]): HubAreaConfig[] {
  const { isAdmin, isChecker, isTreasury, isOperations, isSalesRep, isReportingManager } =
    roleFlags(roles);

  return HUB_AREAS.filter((area) => {
    if (isAdmin) return true;
    switch (area.id) {
      case "command":
        return true;
      case "sell":
        return isSalesRep || isOperations || isChecker || isTreasury;
      case "buy":
        return isOperations || isChecker || isTreasury;
      case "move":
        return isOperations || isChecker;
      case "control":
        return isTreasury || isOperations || isChecker || isReportingManager;
      case "make":
        return isOperations || isAdmin;
      default:
        return false;
    }
  });
}

/**
 * Resolves the canonical active area for any pathname (so deep links and legacy
 * routes keep the sidebar accurately highlighted).
 */
export function activeAreaForPath(pathname: string): HubAreaConfig {
  // Unified document shell (/app/document/<docType>/<id>) belongs to the area
  // that owns the record, so the 5-area sidebar stays correctly highlighted.
  const documentMatch = pathname.match(/^\/app\/document\/([^/]+)/);
  if (documentMatch) {
    const docType = documentMatch[1];
    const byDocType: Record<string, HubAreaId> = {
      sales_order: "sell",
      sales_invoice: "sell",
      credit_note: "sell",
      purchase_order: "buy",
      purchase_invoice: "buy",
      dispatch: "move",
    };
    const areaId = byDocType[docType];
    const match = areaId ? HUB_AREAS.find((a) => a.id === areaId) : undefined;
    if (match) return match;
  }
  for (const area of HUB_AREAS) {
    if (
      area.matchPrefixes.some((prefix) =>
        prefix.endsWith("-")
          ? pathname.startsWith(prefix)
          : pathname === prefix || pathname.startsWith(prefix + "/"),
      )
    ) {
      return area;
    }
  }
  return HUB_AREAS[0];
}

/**
 * Role-filtered secondary sub-navigation links for an area, ensuring zero
 * duplicate routes across areas and respecting existing RBAC route guards.
 */
export function subLinksForArea(areaId: HubAreaId, roles: string[]): HubSubLink[] {
  const { isAdmin, isChecker, isTreasury, isOperations, isSalesRep, isReportingManager } =
    roleFlags(roles);

  switch (areaId) {
    case "command": {
      const items: HubSubLink[] = [
        { label: "Overview", to: "/app/dashboard" },
        ...(isAdmin || isOperations || isChecker || isTreasury
          ? [{ label: "Action Centre", to: "/app/tasks" }]
          : []),
        ...(isChecker || isAdmin ? [{ label: "Checker Desk", to: "/app/checker" }] : []),
        ...(isAdmin ? [{ label: "Alerts", to: "/app/alerts" }] : []),
      ];
      return items.length > 1 ? items : [];
    }

    case "sell": {
      if (isSalesRep && !isAdmin && !isOperations) {
        return [
          { label: "Overview", to: "/app/sales-workbench" },
          { label: "Customers", to: "/app/debtors" },
          { label: "Leads", to: "/app/crm" },
          { label: "Receivables", to: "/app/naughty-list" },
        ];
      }
      return [
        { label: "Overview", to: "/app/sales-workbench" },
        { label: "Customers", to: "/app/debtors" },
        ...(isAdmin ? [{ label: "Leads", to: "/app/crm" }] : []),
        { label: "Quotations", to: "/app/proformas" },
        { label: "Sales Orders", to: "/app/sales-orders" },
        { label: "Invoices", to: "/app/invoices" },
        { label: "Credit & Debit Notes", to: "/app/notes" },
        { label: "Receivables", to: "/app/naughty-list" },
      ];
    }

    case "buy":
      return [
        { label: "Overview", to: "/app/procurement-workbench" },
        { label: "Suppliers", to: "/app/suppliers" },
        { label: "Purchase Orders", to: "/app/purchase-orders" },
        { label: "Goods Receipts", to: "/app/grn" },
        { label: "Purchase Invoices", to: "/app/purchases" },
        { label: "Advances", to: "/app/advances" },
      ];

    case "move":
      return [
        { label: "Overview", to: "/app/warehouse-workbench" },
        { label: "Inventory", to: "/app/inventory" },
        { label: "SKU Catalogue", to: "/app/products" },
        { label: "Warehouses", to: "/app/warehouse" },
        { label: "Stock Transfers", to: "/app/stock-allocation" },
        { label: "Dispatches", to: "/app/dispatches" },
        { label: "Marketplace Fulfilment", to: "/app/marketplace" },
      ];

    case "control": {
      if (isReportingManager && !isAdmin && !isTreasury && !isOperations && !isChecker) {
        return [
          { label: "Reports", to: "/app/reporting" },
          { label: "My Team Reports", to: "/app/reports" },
          { label: "Settings", to: "/app/settings" },
        ];
      }
      const items: HubSubLink[] = [];
      if (isAdmin || isTreasury || isOperations || isChecker) {
        items.push({ label: "Finance", to: "/app/finance-workbench" });
        items.push({ label: "Cash Flow", to: "/app/cash-flow" });
        items.push({ label: "Payments", to: "/app/queue" });
      }
      if (isAdmin || isTreasury || isOperations || isChecker) {
        items.push({ label: "Tally", to: "/app/tally-connector" });
      }
      items.push({ label: "Reports", to: "/app/reporting" });
      if (isAdmin) {
        items.push({ label: "Operations & Users", to: "/app/admin" });
        items.push({ label: "Reminders", to: "/app/reminders" });
      }
      items.push({ label: "Settings", to: "/app/settings" });
      return items;
    }

    case "make":
      return [
        { label: "Overview", to: "/app/manufacturing" },
        { label: "Work Orders", to: "/app/work-orders" },
        { label: "Bill of Materials", to: "/app/boms" },
        { label: "Work Centers", to: "/app/work-centers" },
        { label: "Routings", to: "/app/routings" },
        { label: "Material Issues", to: "/app/material-issues" },
        { label: "Production Receipts", to: "/app/production-receipts" },
        { label: "MRP Plan", to: "/app/mrp-plan" },
      ];

    default:
      return [];
  }
}

/**
 * Default landing route for a given area per role (e.g. reporting_manager
 * lands on Reports when clicking Control instead of Finance Workbench).
 */
export function landingRouteForArea(area: HubAreaConfig, roles: string[]): string {
  const { isAdmin, isTreasury, isOperations, isChecker, isReportingManager } = roleFlags(roles);
  if (area.id === "control" && isReportingManager && !isAdmin && !isTreasury && !isOperations && !isChecker) {
    return "/app/reporting";
  }
  return area.to;
}
