import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import { RefreshCw, Factory } from "lucide-react";
import { PageHeader, StatusPill } from "@/components/ledger-ui";

export const Route = createFileRoute("/app/mrp-plan")({
  component: MrpPlanPage,
});

type MrpPlan = {
  id: string;
  productId: string;
  productSku: string | null;
  productName: string | null;
  planDate: string;
  onHand: number;
  leadTimeDays: number;
  safetyStockDays: number;
  buckets: Array<{
    date: string;
    grossRequirements: number;
    scheduledReceipts: number;
    projectedAvailable: number;
    netRequirement: number;
    plannedOrderRelease: number;
    plannedOrderReceipt: string | null;
  }>;
  recommendedActions: Array<{
    type: "buy" | "make" | "defer";
    productName: string | null;
    date: string;
    quantity: number;
    sourceType: string | null;
    reason: string;
  }>;
  totalNetRequirement: number;
};

export function MrpPlanPage() {
  const qc = useQueryClient();
  const [filterProduct, setFilterProduct] = useState<string>("");

  const { data: plans = [], isLoading } = useQuery({
    queryKey: ["mrpPlan"],
    queryFn: () => api.get<any[]>("/mrp-plan"),
  });

  const recomputeMut = useMutation({
    mutationFn: () => api.post<any>("/mrp-plan/recompute", {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["mrpPlan"] });
      toast.success("MRP plan recomputed");
    },
    onError: (e: any) => toast.error(e?.message || "Recompute failed"),
  });

  const filtered = plans.filter(
    (p: MrpPlan) =>
      !filterProduct ||
      String(p.productSku || p.productId || "")
        .toLowerCase()
        .includes(filterProduct.toLowerCase()),
  );

  return (
    <div className="space-y-4 p-4">
      <Toaster />
      <PageHeader
        title="Material Requirements Planning"
        description="Time-phased net requirements and recommended buy/make actions"
        icon={<Factory className="h-5 w-5" />}
        actions={
          <>
            <input
              className="flex h-10 w-[220px] rounded-md border border-input bg-background px-3 py-2 text-sm"
              placeholder="Filter by product / SKU"
              defaultValue={filterProduct}
              onChange={(e) => setFilterProduct(e.target.value)}
            />
            <Button onClick={() => recomputeMut.mutate()} disabled={recomputeMut.isPending}>
              {recomputeMut.isPending ? (
                "Recomputing…"
              ) : (
                <>
                  <RefreshCw size={16} className="mr-2" /> Recompute plan
                </>
              )}
            </Button>
          </>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>MRP Plans</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-muted-foreground">
              No MRP plans yet. Click <b>Recompute plan</b> to generate net requirements from
              forecast + open orders vs. on-hand stock.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableCell className="text-left">Product</TableCell>
                    <TableCell className="text-right">On hand</TableCell>
                    <TableCell className="text-center">Lead time (d)</TableCell>
                    <TableCell className="text-center">Safety stock (d)</TableCell>
                    <TableCell className="text-right">Net requirement</TableCell>
                    <TableCell className="text-center">Plan date</TableCell>
                    <TableCell className="text-right">Actions</TableCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((p: MrpPlan) => (
                    <TableRow key={p.id}>
                      <TableCell className="text-left font-medium">
                        {p.productName || p.productSku || p.productId}
                      </TableCell>
                      <TableCell className="text-right">{p.onHand}</TableCell>
                      <TableCell className="text-center">{p.leadTimeDays}</TableCell>
                      <TableCell className="text-center">{p.safetyStockDays}</TableCell>
                      <TableCell className="text-right font-medium">
                        {p.totalNetRequirement > 0 ? p.totalNetRequirement : 0}
                      </TableCell>
                      <TableCell className="text-center text-xs text-muted-foreground">
                        {p.planDate}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm">
                          <Factory size={14} className="mr-1" /> View detail
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {filtered.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {filtered.map((p: MrpPlan) => (
            <Card key={p.id}>
              <CardHeader>
                <CardTitle className="text-sm">
                  {p.productName || p.productSku || p.productId}
                </CardTitle>
                <div className="flex gap-2 text-xs text-muted-foreground">
                  <span>On hand: {p.onHand}</span>
                  <span>Net req: {p.totalNetRequirement > 0 ? p.totalNetRequirement : 0}</span>
                </div>
              </CardHeader>
              <CardContent className="p-3 space-y-2">
                <div className="text-xs font-semibold mb-1">Recommended actions</div>
                {p.recommendedActions.length === 0 ? (
                  <div className="text-xs text-muted-foreground">No actions required.</div>
                ) : (
                  <ul className="space-y-1 text-xs">
                    {p.recommendedActions.map((a, i) => (
                      <li key={i} className="flex items-center gap-2 truncate">
                        <StatusPill status={a.type} label={a.type} />
                        <span className="truncate">
                          {a.quantity} {a.productName || p.productId} by {a.date}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="text-xs font-semibold mb-1 mt-2">Horizon buckets (sample)</div>
                <div className="space-y-0.5">
                  {p.buckets.slice(0, 5).map((b) => (
                    <div key={b.date} className="text-xs flex justify-between">
                      <span className="text-muted-foreground truncate">{b.date}</span>
                      <span className="font-mono">
                        {b.netRequirement > 0
                          ? `net+${b.netRequirement}`
                          : `avail ${b.projectedAvailable}`}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
