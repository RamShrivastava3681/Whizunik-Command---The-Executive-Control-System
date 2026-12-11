import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api-client";
import {
  DocumentErrorState,
  DocumentHeader,
  DocumentMainPanel,
  DocumentShellSkeleton,
  DocumentSidePanel,
  WorkflowProgress,
  type DocumentEnvelopeView,
} from "@/components/document/DocumentShell";

export const Route = createFileRoute("/app/document/$docType/$docId")({
  component: DocumentDetailPage,
});

function DocumentDetailPage() {
  const { docType, docId } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["document", docType, docId],
    queryFn: () => api.documents.get(docType, docId),
    staleTime: 15_000,
    retry: 1,
  });

  const comment = useMutation({
    mutationFn: (text: string) =>
      api.documents.addComment(docType, docId, {
        text,
        docNumber: (query.data as DocumentEnvelopeView | undefined)?.header.number ?? null,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["document", docType, docId] });
      qc.invalidateQueries({ queryKey: ["timeline", docType, docId] });
    },
  });

  if (query.isLoading && !query.data) return <DocumentShellSkeleton />;

  if (query.isError && !query.data) {
    const message =
      query.error instanceof Error ? query.error.message : "The document service did not respond.";
    return <DocumentErrorState message={message} onRetry={() => query.refetch()} />;
  }

  const doc = query.data as DocumentEnvelopeView | undefined;
  if (!doc) {
    return (
      <DocumentErrorState
        message="This document could not be found. It may have been deleted or you may not have access."
        onRetry={() => navigate({ to: "/app/dashboard" })}
      />
    );
  }

  const actionHref = doc.side.nextAction?.deepLink ?? doc.header.primaryAction?.deepLink ?? null;

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 pb-16">
      <DocumentHeader doc={doc} actionHref={actionHref} />
      <WorkflowProgress progress={doc.progress} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <DocumentMainPanel doc={doc} />
        </div>
        <DocumentSidePanel
          doc={doc}
          actionHref={actionHref}
          commentPending={comment.isPending}
          onAddComment={(text) => comment.mutateAsync(text).then(() => undefined)}
        />
      </div>
    </div>
  );
}
