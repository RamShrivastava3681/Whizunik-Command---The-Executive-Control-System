import type { ReactNode } from "react";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  Clock,
  History,
  Link2,
  MessageSquare,
  Paperclip,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ─── Shared shape (mirrors backend/src/services/document-detail.service.ts) ──
export type StepState = "done" | "current" | "pending";

export type DocumentEnvelopeView = {
  docType: string;
  docId: string;
  asOf: string;
  header: {
    typeLabel: string;
    number: string | null;
    partyLabel: string;
    partyName: string | null;
    status: string | null;
    statusLabel: string;
    owner: string | null;
    documentDate: string | null;
    dueDate: string | null;
    primaryAction: { label: string; deepLink: string; reason: string } | null;
  };
  progress: {
    steps: Array<{ id: string; label: string; state: StepState }>;
    currentStep: string | null;
  };
  main: {
    lines: Array<{
      description: string;
      sku: string | null;
      hsn: string | null;
      quantity: number | null;
      unit: string | null;
      unitPrice: number | null;
      gstRate: number | null;
      lineTotal: number | null;
    }>;
    lineCount: number;
    linesTruncated: boolean;
    totals: Array<{ label: string; value: number | null; emphasis?: boolean }>;
    addresses: Array<{ label: string; value: string | null }>;
    attachments: Array<{ name: string; url: string }>;
    meta: Array<{ label: string; value: string | null }>;
  };
  technical: {
    visible: boolean;
    sections: Array<{
      id: string;
      label: string;
      rows: Array<{ label: string; value: string }>;
    }>;
  };
  side: {
    nextAction: { label: string; deepLink: string; reason: string } | null;
    timeline: Array<{
      id: string;
      kind: string;
      actor: string;
      text: string | null;
      createdAt: string;
    }>;
    comments: Array<{ id: string; actor: string; text: string; createdAt: string }>;
    related: Array<{ type: string; id: string; number: string | null; deepLink: string | null }>;
    audit: Array<{ id: string; action: string; actor: string; createdAt: string }>;
  };
};

export const UNAVAILABLE = "Not available";

export function docUnavailable(value: string | null | undefined): string {
  return value && String(value).trim().length > 0 ? String(value) : UNAVAILABLE;
}

export function fmtDocMoney(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(Number(value))) return UNAVAILABLE;
  return `₹${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function fmtDocNumber(value: number | null | undefined, unit?: string | null): string {
  if (value == null || !Number.isFinite(Number(value))) return UNAVAILABLE;
  const formatted = Number(value).toLocaleString("en-IN", { maximumFractionDigits: 3 });
  return unit ? `${formatted} ${unit}` : formatted;
}

export function fmtDocDate(value: string | null | undefined): string {
  if (!value) return UNAVAILABLE;
  const d = new Date(String(value).slice(0, 10));
  if (Number.isNaN(d.getTime())) return UNAVAILABLE;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function fmtDocTimestamp(value: string | null | undefined): string {
  if (!value) return UNAVAILABLE;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return UNAVAILABLE;
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

type StatusTone = "success" | "attention" | "critical" | "primary" | "neutral";

function toneForStatus(status: string | null | undefined): StatusTone {
  const s = String(status ?? "").toLowerCase();
  if (["paid", "approved", "completed", "delivered", "closed", "received"].includes(s)) return "success";
  if (["cancelled", "rejected", "failed", "overdue", "blocked"].includes(s)) return "critical";
  if (["draft", "on_hold", "hold", "pending", "pending_review", "pending_approval"].includes(s))
    return "attention";
  if (["confirmed", "verified", "dispatched", "picked", "packed"].includes(s)) return "primary";
  return "neutral";
}

const TONE_CLASS: Record<StatusTone, string> = {
  success:
    "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d] dark:border-sem-success/30 dark:bg-sem-success/10 dark:text-sem-success",
  attention:
    "border-[#fde68a] bg-[#fef3c7] text-[#b45309] dark:border-sem-attention/30 dark:bg-sem-attention/10 dark:text-sem-attention",
  critical:
    "border-[#fecaca] bg-[#fee2e2] text-[#b91c1c] dark:border-sem-critical/30 dark:bg-sem-critical/10 dark:text-sem-critical",
  primary:
    "border-[#bae0fd] bg-[#e9f3fe] text-[#0067c2] dark:border-primary/30 dark:bg-primary/10 dark:text-primary",
  neutral: "border-border bg-[#f1f5f9] text-[#475569] dark:bg-muted/40 dark:text-muted-foreground",
};

export function StatusPill({ status, label }: { status: string | null; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
        TONE_CLASS[toneForStatus(status)],
      )}
    >
      {label}
    </span>
  );
}

/** A. Document header — identical on every record type. */
export function DocumentHeader({
  doc,
  actionHref,
}: {
  doc: DocumentEnvelopeView;
  /** Resolved href for the single primary action (may be null = no action). */
  actionHref: string | null;
}) {
  const action = doc.header.primaryAction;
  return (
    <header className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-xs md:flex-row md:items-start md:justify-between">
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {doc.header.typeLabel}
          </span>
          <span className="text-muted-foreground/50">·</span>
          <span className="font-mono text-xs font-semibold text-foreground">
            {docUnavailable(doc.header.number)}
          </span>
          <StatusPill status={doc.header.status} label={doc.header.statusLabel} />
        </div>
        <h1 className="truncate text-2xl font-semibold tracking-tight text-foreground">
          {docUnavailable(doc.header.partyName)}
        </h1>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
          <span>
            {doc.header.partyLabel}:{" "}
            <span className="font-medium text-foreground">
              {docUnavailable(doc.header.partyName)}
            </span>
          </span>
          <span>
            Owner:{" "}
            <span className="font-medium text-foreground">{docUnavailable(doc.header.owner)}</span>
          </span>
          <span>
            Date: <span className="font-medium text-foreground">{fmtDocDate(doc.header.documentDate)}</span>
          </span>
          <span>
            Due: <span className="font-medium text-foreground">{fmtDocDate(doc.header.dueDate)}</span>
          </span>
        </div>
      </div>

      {/* Strictly ONE primary CTA on the screen. */}
      {action && actionHref ? (
        <a
          href={actionHref}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-[#0067c2] px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#005bab]"
        >
          {action.label}
          <ArrowRight className="h-4 w-4" />
        </a>
      ) : (
        <span className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-border bg-muted/40 px-4 text-sm font-medium text-muted-foreground">
          <ShieldCheck className="h-4 w-4" />
          No action required
        </span>
      )}
    </header>
  );
}

/** B. Contextual workflow progress — only the steps relevant to this type. */
export function WorkflowProgress({ progress }: { progress: DocumentEnvelopeView["progress"] }) {
  if (progress.steps.length === 0) return null;
  return (
    <nav aria-label="Document progress" className="rounded-xl border border-border bg-card p-4 shadow-xs">
      <ol className="flex flex-wrap items-center gap-x-1 gap-y-2">
        {progress.steps.map((step, index) => {
          const done = step.state === "done";
          const current = step.state === "current";
          return (
            <li key={step.id} className="flex items-center gap-1">
              <span
                aria-current={current ? "step" : undefined}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
                  done && "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d]",
                  current && "border-[#bae0fd] bg-[#e9f3fe] font-semibold text-[#0067c2]",
                  !done && !current && "border-border bg-transparent text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold",
                    done && "bg-[#15803d] text-white",
                    current && "bg-[#0067c2] text-white",
                    !done && !current && "bg-muted text-muted-foreground",
                  )}
                >
                  {done ? "✓" : index + 1}
                </span>
                {step.label}
              </span>
              {index < progress.steps.length - 1 && (
                <span aria-hidden className="h-px w-4 bg-border sm:w-6" />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** C. Main content panel — items, taxes, addresses, totals, attachments. */
export function DocumentMainPanel({ doc }: { doc: DocumentEnvelopeView }) {
  const { main } = doc;
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-base font-semibold text-foreground">Line items</h2>
        <p className="text-xs text-muted-foreground">
          {main.lineCount === 0
            ? "No line items recorded"
            : `${main.lineCount} line${main.lineCount === 1 ? "" : "s"}`}
        </p>
      </div>

      {main.lines.length === 0 ? (
        <div className="px-5 py-10 text-center text-xs text-muted-foreground">
          No line items are recorded on this document.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-[#f1f5f9] text-xs font-medium text-[#475569] dark:bg-muted/40 dark:text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">Item</th>
                <th className="px-4 py-2.5">HSN / SAC</th>
                <th className="px-4 py-2.5 text-right">Qty</th>
                <th className="px-4 py-2.5 text-right">Rate</th>
                <th className="px-4 py-2.5 text-right">GST</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {main.lines.map((line, index) => (
                <tr key={`${line.description}-${index}`} className="hover:bg-muted/30">
                  <td className="px-4 py-3">
                    <div className="font-medium text-foreground">{line.description}</div>
                    {line.sku && (
                      <div className="font-mono text-xs text-muted-foreground">{line.sku}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{docUnavailable(line.hsn)}</td>
                  <td className="num px-4 py-3 text-right text-xs text-foreground">
                    {fmtDocNumber(line.quantity, line.unit)}
                  </td>
                  <td className="num px-4 py-3 text-right text-xs text-foreground">
                    {fmtDocMoney(line.unitPrice)}
                  </td>
                  <td className="num px-4 py-3 text-right text-xs text-muted-foreground">
                    {line.gstRate == null ? UNAVAILABLE : `${line.gstRate}%`}
                  </td>
                  <td className="num px-4 py-3 text-right text-xs font-semibold text-foreground">
                    {fmtDocMoney(line.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {main.linesTruncated && (
        <p className="border-t border-border px-5 py-2 text-xs text-[#b45309]">
          Showing the first {main.lines.length} lines. Open the printable view for the full document.
        </p>
      )}

      <div className="grid gap-6 border-t border-border p-5 md:grid-cols-2">
        <div className="space-y-3">
          {main.addresses.map((address) => (
            <div key={address.label}>
              <div className="text-xs font-medium text-muted-foreground">{address.label}</div>
              <div className="mt-0.5 whitespace-pre-line text-sm text-foreground">
                {docUnavailable(address.value)}
              </div>
            </div>
          ))}
          {main.meta.length > 0 && (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 pt-2">
              {main.meta.map((item) => (
                <div key={item.label}>
                  <dt className="text-xs text-muted-foreground">{item.label}</dt>
                  <dd className="text-sm font-medium text-foreground">{docUnavailable(item.value)}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <div className="space-y-1.5 self-start rounded-lg border border-border bg-muted/20 p-4">
          {main.totals.map((total) => (
            <div
              key={total.label}
              className={cn(
                "flex items-center justify-between text-sm",
                total.emphasis && "border-t border-border pt-2 text-base font-semibold text-foreground",
              )}
            >
              <span className={cn(!total.emphasis && "text-muted-foreground")}>{total.label}</span>
              <span className={cn("num", total.emphasis ? "text-foreground" : "font-medium text-foreground")}>
                {fmtDocMoney(total.value)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {main.attachments.length > 0 && (
        <div className="border-t border-border px-5 py-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Paperclip className="h-3.5 w-3.5" />
            Attachments
          </div>
          <ul className="flex flex-wrap gap-2">
            {main.attachments.map((file) => (
              <li key={`${file.name}-${file.url}`}>
                <a
                  href={file.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs text-foreground hover:border-primary/40 hover:text-primary"
                >
                  <Paperclip className="h-3 w-3" />
                  {file.name}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function Accordion({
  title,
  icon,
  defaultOpen = false,
  children,
}: {
  title: string;
  icon?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-border last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium text-foreground hover:bg-muted/30"
      >
        {icon}
        <span className="flex-1">{title}</span>
        <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="px-4 pb-4">{children}</div>}
    </div>
  );
}

/** D. Persistent context side panel: next action, timeline, comments,
 *  related documents, audit history, and the technical drawer. */
export function DocumentSidePanel({
  doc,
  actionHref,
  onAddComment,
  commentPending,
}: {
  doc: DocumentEnvelopeView;
  actionHref: string | null;
  onAddComment: (text: string) => Promise<void> | void;
  commentPending?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const action = doc.side.nextAction;

  const submit = async () => {
    const text = draft.trim();
    if (!text) return;
    await onAddComment(text);
    setDraft("");
  };

  return (
    <aside className="space-y-4">
      {/* Next action */}
      <section className="rounded-xl border border-border bg-card p-4 shadow-xs">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Next action
        </h2>
        {action ? (
          <>
            <p className="mt-2 text-sm font-semibold text-foreground">{action.label}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{action.reason}</p>
            {actionHref && (
              <a
                href={actionHref}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0067c2] hover:underline"
              >
                Go to {action.label.toLowerCase()}
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            )}
          </>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">
            Nothing is waiting on this document right now.
          </p>
        )}
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <Accordion title="Timeline" icon={<Clock className="h-4 w-4 text-muted-foreground" />} defaultOpen>
          {doc.side.timeline.length === 0 ? (
            <p className="text-xs text-muted-foreground">No lifecycle events recorded yet.</p>
          ) : (
            <ul className="space-y-3">
              {doc.side.timeline.map((entry) => (
                <li key={entry.id} className="border-l-2 border-[#e5ebf2] pl-3">
                  <p className="text-xs font-medium text-foreground">
                    {entry.text ?? entry.kind.replace(/_/g, " ")}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {entry.actor} · {fmtDocTimestamp(entry.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Accordion>

        <Accordion title="Comments" icon={<MessageSquare className="h-4 w-4 text-muted-foreground" />}>
          {doc.side.comments.length === 0 ? (
            <p className="text-xs text-muted-foreground">No internal notes yet.</p>
          ) : (
            <ul className="mb-3 space-y-3">
              {doc.side.comments.map((comment) => (
                <li key={comment.id}>
                  <p className="text-xs text-foreground">{comment.text}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {comment.actor} · {fmtDocTimestamp(comment.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <label htmlFor="document-comment" className="sr-only">
            Add an internal comment
          </label>
          <textarea
            id="document-comment"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={2}
            placeholder="Add an internal note…"
            className="w-full resize-none rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <button
            type="button"
            onClick={submit}
            disabled={!draft.trim() || commentPending}
            className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:border-primary/40 hover:text-primary disabled:opacity-50"
          >
            {commentPending ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <MessageSquare className="h-3.5 w-3.5" />
            )}
            Post comment
          </button>
        </Accordion>

        <Accordion title="Related documents" icon={<Link2 className="h-4 w-4 text-muted-foreground" />}>
          {doc.side.related.length === 0 ? (
            <p className="text-xs text-muted-foreground">No linked documents yet.</p>
          ) : (
            <ul className="space-y-2">
              {doc.side.related.map((related) => (
                <li key={`${related.type}-${related.id}`} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-xs text-foreground">
                    <span className="text-muted-foreground">{related.type.replace(/_/g, " ")}</span>
                    {related.number ? ` · ${related.number}` : ""}
                  </span>
                  {related.deepLink ? (
                    <a
                      href={related.deepLink}
                      className="shrink-0 text-xs font-semibold text-[#0067c2] hover:underline"
                    >
                      Open
                    </a>
                  ) : (
                    <span className="shrink-0 text-[11px] text-muted-foreground">{UNAVAILABLE}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Accordion>

        <Accordion title="Audit history" icon={<History className="h-4 w-4 text-muted-foreground" />}>
          {doc.side.audit.length === 0 ? (
            <p className="text-xs text-muted-foreground">No audit entries recorded.</p>
          ) : (
            <ul className="space-y-2">
              {doc.side.audit.map((entry) => (
                <li key={entry.id} className="text-xs">
                  <span className="font-medium text-foreground">
                    {entry.action.replace(/[._]/g, " ")}
                  </span>
                  <span className="block text-[11px] text-muted-foreground">
                    {entry.actor} · {fmtDocTimestamp(entry.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Accordion>

        {doc.technical.visible && doc.technical.sections.length > 0 && (
          <Accordion title="Technical details">
            <div className="space-y-3">
              {doc.technical.sections.map((section) => (
                <div key={section.id}>
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {section.label}
                  </div>
                  <dl className="space-y-1">
                    {section.rows.map((row) => (
                      <div key={row.label} className="flex items-start justify-between gap-3">
                        <dt className="text-[11px] text-muted-foreground">{row.label}</dt>
                        <dd className="max-w-[60%] break-all text-right font-mono text-[11px] text-foreground">
                          {row.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          </Accordion>
        )}
      </section>
    </aside>
  );
}

/** Loading skeleton for the whole shell (identical layout, no layout shift). */
export function DocumentShellSkeleton() {
  return (
    <div className="mx-auto max-w-[1440px] space-y-6 py-4">
      <div className="h-32 animate-pulse rounded-xl border border-border bg-card" />
      <div className="h-16 animate-pulse rounded-xl border border-border bg-card" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="h-96 animate-pulse rounded-xl border border-border bg-card lg:col-span-2" />
        <div className="h-96 animate-pulse rounded-xl border border-border bg-card" />
      </div>
    </div>
  );
}

export function DocumentErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-12 md:px-6">
      <div className="rounded-xl border border-border bg-card p-8 text-center shadow-xs">
        <AlertTriangle className="mx-auto h-8 w-8 text-[#b45309]" />
        <h2 className="mt-3 text-base font-semibold text-foreground">Unable to load this document</h2>
        <p className="mt-1 text-sm text-muted-foreground">{message}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:border-primary hover:text-primary"
          >
            <RefreshCw className="h-4 w-4" />
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
