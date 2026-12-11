/**
 * WhizUnik Command — Compliance Exception Banner
 *
 * Surfaces missing IRN, e-Way Bill, transporter, insufficient stock, and
 * Tally validation failures as clear, actionable exceptions. Each banner
 * has ONE primary action that deep-links directly to the fix.
 */

import { AlertTriangle, FileWarning, Truck, ArrowRight } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import type { ComplianceException } from "@/lib/smart-defaults";

type ComplianceExceptionBannerProps = {
  exceptions: ComplianceException[];
  className?: string;
};

export function ComplianceExceptionBanner({
  exceptions,
  className,
}: ComplianceExceptionBannerProps) {
  if (exceptions.length === 0) return null;

  const critical = exceptions.filter((e) => e.severity === "critical");
  const attention = exceptions.filter((e) => e.severity === "attention");

  return (
    <div className={cn("space-y-2", className)}>
      {critical.length > 0 && (
        <div className="rounded-lg border border-[b91c1c] bg-[#fee2e2] p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0 text-[b91c1c] mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-[b91c1c] mb-1">
                Action required — cannot proceed
              </p>
              <ul className="space-y-1 text-sm text-[#b91c1c]/90">
                {critical.map((exc) => (
                  <li key={exc.id} className="flex items-start gap-2">
                    <span className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full border border-current/50 px-1 py-0 text-[10px] font-bold">
                      !
                    </span>
                    <div className="min-w-0">
                      <p className="text-foreground">{exc.message}</p>
                      <Link
                        to={exc.deepLink as never}
                        className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#0067c2] hover:underline"
                      >
                        {exc.actionLabel} <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {attention.length > 0 && (
        <div className="rounded-lg border border-[b45309] bg-[#fef3c7] p-4">
          <div className="flex items-start gap-3">
            <FileWarning className="h-5 w-5 shrink-0 text-[b45309] mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-[b45309] mb-1">
                Attention needed
              </p>
              <ul className="space-y-1 text-sm text-[#b45309]/90">
                {attention.map((exc) => (
                  <li key={exc.id} className="flex items-start gap-2">
                    <span className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full border border-current/50 px-1 py-0 text-[10px] font-bold">
                      ⚠
                    </span>
                    <div className="min-w-0">
                      <p className="text-foreground">{exc.message}</p>
                      <Link
                        to={exc.deepLink as never}
                        className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#0067c2] hover:underline"
                      >
                        {exc.actionLabel} <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
