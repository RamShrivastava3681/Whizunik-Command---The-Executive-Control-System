/**
 * WhizUnik Command — Guided Workflow Wizards
 *
 * Reusable guided workflow system that turns complex multi-step operations
 * into calm, obvious progressions. Each flow shows only the steps relevant
 * to the current document, highlights what's done / what's current / what's
 * pending, and surfaces ONE primary action to advance to the next step.
 *
 * Auto-advance rule: when a step is completed, the system automatically
 * creates or surfaces the next task — the user never hunts through menus.
 */

import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ChevronRight,
  ExternalLink,
  Package,
  ShoppingBag,
  ShoppingCart,
  Truck,
  Wallet,
  FileText,
  CreditCard,
  AlertTriangle,
  Store,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useState, useMemo, useCallback } from "react";
import { colors, typography, radius, shadows, STATUS_TONE_MAP } from "@/lib/design-tokens";

// ─── Types ───────────────────────────────────────────────────────────────

export type StepState = "done" | "current" | "pending" | "blocked";

export type WorkflowStep = {
  id: string;
  label: string;
  /** Short explanation of what happens at this step (shown in the step card). */
  description?: string;
  /** What needs to happen next at this step (shown when current). */
  nextAction?: string;
  /** Deep-link route for this step (optional — if absent, step is informational). */
  to?: string;
  /** Search params for the deep link. */
  search?: Record<string, string>;
  /** Icon for the step. */
  icon?: React.ComponentType<{ className?: string }>;
  /** Whether this step is complete (computed by flow logic). */
  done?: boolean;
  /** Whether this step is currently active. */
  active?: boolean;
  /** Computed step state (done/current/pending/blocked). */
  state?: StepState;
};

export type WorkflowFlow = {
  id: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  steps: WorkflowStep[];
  /** Callback fired when the user advances from one step to the next. */
  onAdvance?: (fromStepId: string, toStepId: string) => void;
};

export type WorkflowContext = {
  currentStepId: string | null;
  completedStepIds: string[];
  blockedStepIds: string[];
  /** The document this flow is for (for deep-linking context). */
  documentId?: string | null;
  documentType?: string | null;
  documentNumber?: string | null;
};

// ─── Core Wizard Component ───────────────────────────────────────────────

type GuidedWorkflowWizardProps = {
  flow: WorkflowFlow;
  context: WorkflowContext;
  /** If true, renders as a compact strip (for side panels). Default: full card. */
  compact?: boolean;
  /** Override the primary CTA label. */
  ctaLabel?: string;
  /** Show a "What this means" explainer under each step. */
  showDescriptions?: boolean;
};

export function GuidedWorkflowWizard({
  flow,
  context,
  compact = false,
  ctaLabel,
  showDescriptions = true,
}: GuidedWorkflowWizardProps) {
  const { currentStepId, completedStepIds, blockedStepIds } = context;

  const steps = useMemo(
    () =>
      flow.steps.map((step) => {
        const done = completedStepIds.includes(step.id);
        const active = step.id === currentStepId && !done;
        const blocked = blockedStepIds.includes(step.id);
        let state: StepState = "pending";
        if (blocked) state = "blocked";
        else if (done) state = "done";
        else if (active) state = "current";
        return { ...step, state, done, active };
      }),
    [flow.steps, currentStepId, completedStepIds, blockedStepIds],
  );

  const currentStep = steps.find((s) => s.state === "current");
  const nextStep = steps.find((s) => s.state === "pending");
  const completedCount = steps.filter((s) => s.state === "done").length;
  const totalSteps = steps.length;
  const progressPct = totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0;

  const handleAdvance = useCallback(
    (step: WorkflowStep) => {
      if (!step.to) return;
      flow.onAdvance?.(currentStep?.id ?? "", step.id);
    },
    [currentStep?.id, flow.onAdvance],
  );

  const StepIcon = ({ step }: { step: WorkflowStep }) => {
    const Icon = step.icon ?? ChevronRight;
    const tone = step.state ? STATUS_TONE_MAP[step.state] : "neutral";
    const toneCls =
      tone === "success"
        ? "text-[15803d]"
        : tone === "attention"
          ? "text-[b45309]"
          : tone === "critical"
            ? "text-[b91c1c]"
            : "text-[#0067c2]";
    return (
      <span
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border",
          step.state === "done" ? "border-[#15803d] bg-[#15803d]" : "",
          step.state === "current" ? "border-[#0067c2] bg-[#0067c2]" : "",
          step.state === "blocked" ? "border-[b91c1c] bg-[b91c1c]" : "border-border bg-muted",
        )}
      >
        <Icon className={cn("h-4 w-4", step.state === "done" ? "text-white" : toneCls)} />
      </span>
    );
  };

  if (compact) {
    return (
      <div className={cn("overflow-hidden rounded-xl border border-border bg-card p-4 shadow-xs")}>
        <div className="flex items-center gap-2 mb-3">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {flow.label}
          </span>
          <span className="ml-auto text-[10px] font-medium text-muted-foreground">
            {completedCount} / {totalSteps}
          </span>
        </div>
        <div className="w-full bg-muted/30 rounded-full h-1.5 overflow-hidden">
          <div
            className="h-full bg-[#0067c2] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="flex items-center gap-2 mt-2 text-xs">
          {steps.map((step, i) => (
            <span key={step.id} className="flex items-center gap-1">
              <StepIcon step={step} />
              <span className={cn("font-medium", step.state === "done" ? "text-[15803d]" : step.state === "current" ? "text-[#0067c2] font-semibold" : "text-muted-foreground")}>
                {step.label}
              </span>
              {i < steps.length - 1 && <ChevronRight className="h-3 w-3 text-muted-foreground" />}
            </span>
          ))}
        </div>
        {currentStep && (
          <div className="mt-3 pt-2 border-t border-border">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
              Next action
            </div>
            <p className="text-sm text-foreground">{currentStep.nextAction ?? "Review this step"}</p>
            {currentStep.to && (
              <Link
                to={currentStep.to as never}
                search={currentStep.search as never}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#0067c2] hover:underline"
              >
                Go to {currentStep.label}{" "}
                <ArrowRight className="h-3 w-3" />
              </Link>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <section
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-card shadow-xs",
        compact ? "p-4" : "p-6",
      )}
    >
      <div className="mb-4 flex items-center gap-2">
        <flow.icon className="h-5 w-5 text-[#0067c2]" />
        <h2 className="text-base font-semibold text-foreground">{flow.label}</h2>
      </div>
      <p className="text-sm text-muted-foreground mb-6">{flow.description}</p>

      {/* Progress bar */}
      <div className="w-full bg-muted/30 rounded-full h-1.5 mb-6 overflow-hidden">
        <div
          className="h-full bg-[#0067c2] transition-all duration-500 ease-out"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Step timeline */}
      <div className="space-y-2 mb-6">
        {steps.map((step, index) => {
          const isLast = index === steps.length - 1;
          return (
            <div
              key={step.id}
              className={cn(
                "flex items-center gap-3 py-2 px-3 rounded-lg transition-colors duration-200",
                step.state === "done"
                  ? "border border-[#bbf7d0]/60 bg-[#f0fdf4]/50"
                  : step.state === "current"
                    ? "border border-[#bae0fd]/60 bg-[#f0f9ff]/60"
                    : step.state === "blocked"
                      ? "border border-[#fecaca]/60 bg-[#fff5f5]/50"
                      : "border-transparent bg-transparent hover:bg-muted/40",
              )}
            >
              <StepIcon step={step} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span
                    className={cn(
                      "text-sm font-medium",
                      step.state === "done" ? "text-[15803d]" : step.state === "current" ? "text-[#0067c2]" : "text-[#475569]",
                    )}
                  >
                    {step.label}
                  </span>
                  {step.state === "done" && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[15803d]" />
                  )}
                  {step.state === "blocked" && (
                    <AlertTriangle className="h-3.5 w-3.5 text-[b91c1c]" />
                  )}
                </div>
                {showDescriptions && step.description && (
                  <p className="text-xs text-muted-foreground mt-0.5">{step.description}</p>
                )}
                {step.state === "current" && step.nextAction && (
                  <p className="text-xs font-medium text-[#0067c2] mt-1">
                    Next: {step.nextAction}
                  </p>
                )}
              </div>
              {step.state === "current" && step.to && (
                <Link
                  to={step.to as never}
                  search={step.search as never}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0067c2] hover:underline px-2 py-1"
                >
                  {ctaLabel ?? "Open step"}{" "}
                  <ArrowRight className="h-3 w-3" />
                </Link>
              )}
              {!isLast && (
                <span
                  className={cn(
                    "h-px flex-1 mx-1",
                    step.state === "done" ? "bg-[#15803d]" : step.state === "current" ? "bg-[#0067c2]" : "bg-border",
                  )}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Summary card for current step */}
      {currentStep && currentStep.to && (
        <div
          className={cn(
            "rounded-lg border border-border bg-[#e9f3fe] p-4",
            compact ? "border-l-4 border-[#0067c2]" : "",
          )}
        >
          <div className="flex items-start gap-3">
            <Clock className="h-4 w-4 text-[#0067c2] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0067c2] mb-1">
                What needs to happen next
              </p>
              <p className="text-sm text-foreground">{currentStep.nextAction}</p>
              <Link
                to={currentStep.to as never}
                search={currentStep.search as never}
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#0067c2] hover:underline"
              >
                Go to {currentStep.label}{" "}
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {!currentStep && nextStep && (
        <div className="rounded-lg border border-border bg-[#fef3c7] p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-4 w-4 text-[b45309] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-[b45309] mb-1">
                Ready to begin
              </p>
              <p className="text-sm text-foreground">
                {nextStep.nextAction ?? `Start the ${nextStep.label} step`}
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

// ─── Flow Definitions ────────────────────────────────────────────────────

export const SALES_FLOW: WorkflowFlow = {
  id: "sales",
  label: "Sales Order Fulfilment",
  description:
    "From first customer contact to payment received. Each step creates the next task automatically.",
  icon: ShoppingBag,
  steps: [
    {
      id: "customer",
      label: "Customer",
      description: "Select or create the customer record. GSTIN auto-fetches billing details where supported.",
      nextAction: "Choose or add the customer",
      icon: ShoppingBag,
    },
    {
      id: "quote",
      label: "Quote / Proforma",
      description: "Raise a quotation or proforma invoice with line items, prices, and GST.",
      nextAction: "Create quote from customer",
      icon: FileText,
      to: "/app/proformas",
    },
    {
      id: "sales_order",
      label: "Sales Order",
      description: "Convert the accepted quote into a sales order. Stock is pre-checked before approval.",
      nextAction: "Convert quote to sales order",
      icon: FileText,
      to: "/app/sales-orders",
    },
    {
      id: "approval",
      label: "Approval",
      description: "Warehouse and checker review the order. Insufficient stock blocks approval.",
      nextAction: "Approve the sales order",
      icon: CheckCircle2,
    },
    {
      id: "dispatch",
      label: "Dispatch",
      description: "Pick, pack, and dispatch the goods. Inventory is deducted when dispatched.",
      nextAction: "Create dispatch note",
      icon: Truck,
      to: "/app/dispatches",
    },
    {
      id: "invoice",
      label: "Invoice",
      description: "Raise the tax invoice after dispatch. IRN and e-Way Bill are recorded before issue.",
      nextAction: "Create tax invoice",
      icon: FileText,
      to: "/app/invoices",
    },
    {
      id: "payment",
      label: "Payment",
      description: "Record the customer payment (UTR) to close the invoice.",
      nextAction: "Record payment received",
      icon: Wallet,
      to: "/app/invoices",
    },
  ],
};

export const PROCUREMENT_FLOW: WorkflowFlow = {
  id: "procurement",
  label: "Purchase to Pay",
  description:
    "From supplier selection to supplier payment. Receipts and invoices link automatically to the PO.",
  icon: ShoppingCart,
  steps: [
    {
      id: "supplier",
      label: "Supplier",
      description: "Select or onboard the supplier. GSTIN and address auto-fill from the master.",
      nextAction: "Choose or add the supplier",
      icon: Truck,
    },
    {
      id: "purchase_order",
      label: "Purchase Order",
      description: "Raise the PO with lines, prices, and GST. Two-checker approval before sending.",
      nextAction: "Create purchase order",
      icon: FileText,
      to: "/app/purchase-orders",
    },
    {
      id: "receipt",
      label: "Goods Receipt",
      description: "Record the GRN when goods arrive. Stock is credited automatically.",
      nextAction: "Record goods receipt (GRN)",
      icon: Package,
      to: "/app/grn",
    },
    {
      id: "purchase_invoice",
      label: "Purchase Invoice",
      description: "Capture the supplier invoice linked to the PO and GRN. Approved for payment.",
      nextAction: "Record supplier invoice",
      icon: FileText,
      to: "/app/purchases",
    },
    {
      id: "payment",
      label: "Payment",
      description: "Record the supplier payment to close the payable.",
      nextAction: "Record payment to supplier",
      icon: Wallet,
      to: "/app/queue",
    },
  ],
};

export const WAREHOUSE_DISPATCH_FLOW: WorkflowFlow = {
  id: "warehouse",
  label: "Warehouse & Dispatch",
  description:
    "From stock availability to delivery confirmation. Picking, packing, and dispatch flow in sequence.",
  icon: Truck,
  steps: [
    {
      id: "stock_check",
      label: "Stock Check",
      description: "Verify sufficient stock before committing to dispatch.",
      nextAction: "Check available stock",
      icon: Package,
    },
    {
      id: "picking",
      label: "Picking",
      description: "Pick the ordered lines from the warehouse location.",
      nextAction: "Create picking task",
      icon: Package,
    },
    {
      id: "packing",
      label: "Packing",
      description: "Pack picked items, generate the packing slip and e-Way Bill.",
      nextAction: "Pack and generate documents",
      icon: Package,
    },
    {
      id: "dispatch",
      label: "Dispatch",
      description: "Confirm the handoff to the transporter. Inventory is debited on dispatch.",
      nextAction: "Confirm dispatch",
      icon: Truck,
      to: "/app/dispatches",
    },
    {
      id: "delivery",
      label: "Delivery",
      description: "Mark goods as delivered to close the fulfilment loop.",
      nextAction: "Mark as delivered",
      icon: Truck,
    },
  ],
};

export const FINANCE_TALLY_FLOW: WorkflowFlow = {
  id: "finance",
  label: "Finance & Tally Compliance",
  description:
    "From invoice issuance to Tally export. Payments, IRN, e-Way Bill, and GST compliance in order.",
  icon: Wallet,
  steps: [
    {
      id: "invoice_review",
      label: "Invoice Review",
      description: "Review issued invoices and queue them for funding.",
      nextAction: "Review pending invoices",
      icon: FileText,
      to: "/app/invoices",
    },
    {
      id: "payment",
      label: "Payment",
      description: "Record customer payments (UTR) against invoices.",
      nextAction: "Record payment received",
      icon: CreditCard,
      to: "/app/queue",
    },
    {
      id: "irn",
      label: "IRN / E-Way Bill",
      description: "Record IRN and e-Way Bill numbers from Tally before invoice issue.",
      nextAction: "Upload IRN from Tally",
      icon: FileText,
      to: "/app/invoices",
    },
    {
      id: "tally_batch",
      label: "Tally Batch",
      description: "Auto-prepared Tally batch ready for export — no manual search needed.",
      nextAction: "Review Tally batch",
      icon: FileText,
      to: "/app/tally-connector",
    },
    {
      id: "gst_compliance",
      label: "GST Compliance",
      description: "GST return-ready data from invoices and purchase bills.",
      nextAction: "Review GST position",
      icon: AlertTriangle,
    },
  ],
};

export const MARKETPLACE_FLOW: WorkflowFlow = {
  id: "marketplace",
  label: "Marketplace Fulfilment",
  description:
    "From marketplace order received to settlement matched. Stock reserved, picked, packed, dispatched, settled.",
  icon: Store,
  steps: [
    {
      id: "order_received",
      label: "Order Received",
      description: "Marketplace order imported and matched to a WhizUnik sales order.",
      nextAction: "Review imported order",
      icon: Store,
    },
    {
      id: "stock_reserved",
      label: "Stock Reserved",
      description: "Stock is reserved against the marketplace order before picking.",
      nextAction: "Reserve stock",
      icon: Package,
    },
    {
      id: "picking",
      label: "Picking",
      description: "Pick the marketplace order lines from the warehouse.",
      nextAction: "Create picking task",
      icon: Package,
    },
    {
      id: "packing",
      label: "Packing",
      description: "Pack and generate the marketplace packing slip.",
      nextAction: "Pack order",
      icon: Package,
    },
    {
      id: "dispatched",
      label: "Dispatched",
      description: "Confirm dispatch to the marketplace carrier.",
      nextAction: "Confirm dispatch",
      icon: Truck,
      to: "/app/dispatches",
    },
    {
      id: "settlement",
      label: "Settlement",
      description: "Match the marketplace payout to the settlement register at month-end.",
      nextAction: "Match settlement",
      icon: CreditCard,
    },
  ],
};

export const WORKFLOW_FLOWS: Record<string, WorkflowFlow> = {
  sales: SALES_FLOW,
  procurement: PROCUREMENT_FLOW,
  warehouse: WAREHOUSE_DISPATCH_FLOW,
  finance: FINANCE_TALLY_FLOW,
  marketplace: MARKETPLACE_FLOW,
};

// ─── Convenience: build context from a document envelope ─────────────────

export function buildWorkflowContextFromDocument({
  docType,
  docNumber,
  status,
  linkedDocs,
}: {
  docType: string;
  docNumber?: string | null;
  status?: string | null;
  linkedDocs?: Array<{ type: string; id: string; number: string | null }>;
}): WorkflowContext {
  const docTypeLower = String(docType ?? "").toLowerCase();

  // Sales order lifecycle mapping
  if (docTypeLower === "sales_order") {
    const reached = {
      customer: true,
      quote: !!linkedDocs?.find((d) => d.type === "proforma"),
      sales_order: true,
      approval: ["confirmed", "partially_dispatched", "fully_dispatched"].includes(String(status)),
      dispatch: String(status) === "fully_dispatched",
      invoice: !!linkedDocs?.find((d) => d.type === "sales_invoice"),
      payment: false,
    };
    const currentStep =
      reached.payment
        ? "payment"
        : reached.invoice
          ? "invoice"
          : reached.dispatch
            ? "dispatch"
            : reached.approval
              ? "approval"
              : reached.sales_order
                ? "sales_order"
                : reached.quote
                  ? "quote"
                  : "customer";
    const completed = Object.entries(reached)
      .filter(([, v]) => v)
      .map(([k]) => k)
      .filter((k) => k !== currentStep);
    return {
      currentStepId: currentStep,
      completedStepIds: completed,
      blockedStepIds: [],
      documentType: "sales_order",
      documentNumber: docNumber ?? null,
    };
  }

  // Purchase order lifecycle mapping
  if (docTypeLower === "purchase_order") {
    const reached = {
      supplier: true,
      purchase_order: ["approved", "sent", "partially_received", "fully_received"].includes(String(status)),
      receipt: String(status) === "fully_received",
      purchase_invoice: !!linkedDocs?.find((d) => d.type === "purchase_invoice"),
      payment: false,
    };
    const currentStep =
      reached.payment
        ? "payment"
        : reached.purchase_invoice
          ? "purchase_invoice"
          : reached.receipt
            ? "receipt"
            : reached.purchase_order
              ? "purchase_order"
              : "supplier";
    const completed = Object.entries(reached)
      .filter(([, v]) => v)
      .map(([k]) => k)
      .filter((k) => k !== currentStep);
    return {
      currentStepId: currentStep,
      completedStepIds: completed,
      blockedStepIds: [],
      documentType: "purchase_order",
      documentNumber: docNumber ?? null,
    };
  }

  // Default: generic flow
  return {
    currentStepId: null,
    completedStepIds: [],
    blockedStepIds: [],
    documentType: docType,
    documentNumber: docNumber ?? null,
  };
}
