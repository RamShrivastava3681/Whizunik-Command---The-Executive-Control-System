/**
 * WhizUnik Command — Guided Workflow Page
 *
 * Renders a guided workflow wizard for a specific flow type (sales,
 * procurement, warehouse, finance, marketplace). Can be opened standalone
 * or embedded in a document detail side panel via ?flow=...&docType=...&docId=...
 *
 * When a step is completed, the system auto-surfaces the next task via the
 * single primary CTA. The user never hunts through menus.
 */

import { createFileRoute, useNavigate, Link, useSearch } from "@tanstack/react-router";
import { useState, useMemo, useEffect } from "react";
import { ArrowRight, LayoutDashboard, ShoppingBag, ShoppingCart, Truck, Wallet, Store, FileText } from "lucide-react";
import { GuidedWorkflowWizard, WORKFLOW_FLOWS, type WorkflowContext } from "@/components/guided-workflow";
import { buildWorkflowContextFromDocument } from "@/components/guided-workflow";
import api from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/guided-workflow/$flowId")({
  component: GuidedWorkflowPageRoute,
  validateSearch: (search: Record<string, unknown>): {
    docType?: string;
    docId?: string;
    docNumber?: string;
    from?: string;
  } => ({
    docType: typeof search.docType === "string" ? search.docType : undefined,
    docId: typeof search.docId === "string" ? search.docId : undefined,
    docNumber: typeof search.docNumber === "string" ? search.docNumber : undefined,
    from: typeof search.from === "string" ? search.from : undefined,
  }),
});

function GuidedWorkflowPageRoute() {
  const search = Route.useSearch();
  const { flowId } = Route.useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const flow = WORKFLOW_FLOWS[flowId];
  if (!flow) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-12 text-center text-sm text-muted-foreground">
        Unknown workflow: {flowId}
      </div>
    );
  }

  // Load linked document context if provided
  const [docContext, setDocContext] = useState<{
    docType?: string;
    docNumber?: string | null;
    status?: string | null;
    linkedDocs?: Array<{ type: string; id: string; number: string | null }>;
  }>({});

  useEffect(() => {
    if (!search.docId || !search.docType) return;
    api.documents
      .get(search.docType, search.docId)
      .then((doc: any) => {
        setDocContext({
          docType: search.docType,
          docNumber: doc?.header?.number ?? search.docNumber ?? null,
          status: doc?.header?.status ?? null,
          linkedDocs: doc?.side?.related ?? [],
        });
      })
      .catch(() => {
        // Best-effort — context stays empty
      });
  }, [search.docId, search.docType]);

  const context: WorkflowContext = useMemo(
    () => ({
      currentStepId: docContext.status ? buildWorkflowContextFromDocument({
        docType: docContext.docType ?? "",
        docNumber: docContext.docNumber,
        status: docContext.status,
        linkedDocs: docContext.linkedDocs,
      }).currentStepId : null,
      completedStepIds: docContext.status ? buildWorkflowContextFromDocument({
        docType: docContext.docType ?? "",
        docNumber: docContext.docNumber,
        status: docContext.status,
        linkedDocs: docContext.linkedDocs,
      }).completedStepIds : [],
      blockedStepIds: [],
      documentId: search.docId ?? undefined,
      documentType: search.docType ?? undefined,
      documentNumber: search.docNumber ?? null,
    }),
    [docContext, search.docId, search.docType, search.docNumber],
  );

  const FlowIconMap: Record<string, any> = {
    sales: ShoppingBag,
    procurement: ShoppingCart,
    warehouse: Truck,
    finance: Wallet,
    marketplace: Store,
  };
  const FlowIcon: any = FlowIconMap[flowId] ?? LayoutDashboard;

  const handleAdvance = (fromStepId: string, toStepId: string) => {
    // Navigate to the target step's deep link if defined
    const step = flow.steps.find((s) => s.id === toStepId);
    if (step?.to) {
      navigate({ to: step.to, search: step.search });
    }
  };

  const breadcrumbLabel = useMemo(() => {
    const labels: Record<string, string> = {
      sales: "Sales Order Fulfilment",
      procurement: "Purchase to Pay",
      warehouse: "Warehouse & Dispatch",
      finance: "Finance & Tally Compliance",
      marketplace: "Marketplace Fulfilment",
    };
    return labels[flowId] ?? flow.label;
  }, [flowId, flow.label]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 md:px-8 md:py-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-2">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
            <FlowIcon className="h-4 w-4 text-[#0067c2]" />
            <span>Guided workflow</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{breadcrumbLabel}</h1>
          <p className="text-sm text-muted-foreground">{flow.description}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/app/dashboard"
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:border-primary/40 hover:text-primary"
          >
            <ArrowRight className="h-3 w-3" /> Back to Command Centre
          </Link>
        </div>
      </div>

      {/* Document context banner (when opened from a document) */}
      {search.docId && (
        <div className="rounded-lg border border-border bg-[#fef3c7] p-3">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[b45309]" />
            <span className="text-sm text-foreground">
              Context: {docContext.docType?.replace(/_/g, " ").toUpperCase()} {docContext.docNumber ?? ""}
            </span>
          </div>
        </div>
      )}

      {/* The wizard */}
      <GuidedWorkflowWizard
        flow={flow}
        context={context}
        compact={false}
        showDescriptions
      />

      {/* Role hint */}
      <div className="mt-6 text-xs text-muted-foreground">
        {user && (
          <p>
            Role:{""}
            {(user.roles ?? []).map((r) => r.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())).join(", ")}
          </p>
        )}
        Steps completed are saved automatically. The next step appears as soon as the previous one is done.
      </div>
    </div>
  );
}
