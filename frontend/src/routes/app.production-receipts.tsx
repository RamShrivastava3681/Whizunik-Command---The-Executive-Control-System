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
import { Plus, Trash2, Edit3, RefreshCw, XCircle, PackageCheck } from "lucide-react";
import { PageHeader, StatusPill } from "@/components/ledger-ui";
import { Dialog, FooterButtons } from "@/components/dialog";

export const Route = createFileRoute("/app/production-receipts")({
  component: ProductionReceiptsPage,
});

type ProductionReceipt = {
  id: string;
  receiptNumber: string;
  workOrderId: string;
  woNumber: string | null;
  productName: string | null;
  warehouse: string | null;
  receiptDate: string;
  status: "draft" | "confirmed" | "cancelled";
  lines: Array<{
    finishedGoodName: string;
    plannedQty: number;
    receiptQty: number;
    scrappedQty: number;
  }>;
};

export function ProductionReceiptsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<any>(null);

  const { data: items = [] } = useQuery({
    queryKey: ["productionReceipts"],
    queryFn: () => api.get<any[]>("/production-receipts"),
  });

  const createMut = useMutation({
    mutationFn: (data: any) => api.post<any>("/production-receipts", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["productionReceipts"] });
      setOpen(false);
      setDraft(null);
      toast.success("Production receipt created");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to create receipt"),
  });

  const actionMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "confirm" | "cancel" }) =>
      api.post<any>(`/production-receipts/${id}/${action}`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["productionReceipts"] });
      toast.success("Receipt updated");
    },
    onError: (e: any) => toast.error(e?.message || "Action failed"),
  });

  const removeMut = useMutation({
    mutationFn: (id: string) => api.delete(`/production-receipts/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["productionReceipts"] });
      toast.success("Receipt deleted");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to delete receipt"),
  });

  const openCreate = () => {
    setDraft(null);
    setOpen(true);
  };
  const openEdit = (r: ProductionReceipt) => {
    setDraft({ ...r });
    setOpen(true);
  };

  return (
    <div className="space-y-4 p-4">
      <Toaster />
      <PageHeader
        title="Production Receipts"
        description="Receive finished goods to stock (stock in)"
        icon={<PackageCheck className="h-5 w-5" />}
        actions={
          <Button onClick={openCreate} disabled={createMut.isPending}>
            <Plus size={18} className="mr-2" /> New Receipt
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Production Receipts</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableCell>Receipt No.</TableCell>
                  <TableCell className="text-left">Work Order</TableCell>
                  <TableCell className="text-left">Product</TableCell>
                  <TableCell className="text-center">Lines</TableCell>
                  <TableCell className="text-center">Status</TableCell>
                  <TableCell className="text-right">Actions</TableCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((r: ProductionReceipt) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono">{r.receiptNumber}</TableCell>
                    <TableCell className="text-left">{r.woNumber || r.workOrderId}</TableCell>
                    <TableCell className="text-left">{r.productName || "—"}</TableCell>
                    <TableCell className="text-center">{r.lines.length}</TableCell>
                    <TableCell>
                      <StatusPill status={r.status} label={r.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center gap-1">
                        {r.status === "draft" && (
                          <>
                            <Button variant="ghost" size="sm" onClick={() => openEdit(r)}>
                              <Edit3 size={14} />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => removeMut.mutate(r.id)}
                              disabled={removeMut.isPending}
                            >
                              <Trash2 size={14} />
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => actionMut.mutate({ id: r.id, action: "confirm" })}
                              disabled={actionMut.isPending}
                            >
                              <PackageCheck size={14} /> Confirm
                            </Button>
                          </>
                        )}
                        {r.status === "confirmed" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => actionMut.mutate({ id: r.id, action: "cancel" })}
                            disabled={actionMut.isPending}
                          >
                            <XCircle size={14} /> Cancel
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {items.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-4">
                      No production receipts.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
          setDraft(null);
        }}
        title={draft ? "Edit Production Receipt" : "New Production Receipt"}
      >
        <form className="space-y-4 p-4 max-w-lg">
          <div className="space-y-1">
            <label className="text-sm font-medium text-muted-foreground">Work Order ID</label>
            <input
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              defaultValue={draft?.workOrderId || ""}
              onChange={(e) => setDraft({ ...draft, workOrderId: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-muted-foreground">
              Product (finished good)
            </label>
            <input
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              defaultValue={draft?.productName || ""}
              onChange={(e) => setDraft({ ...draft, productName: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-muted-foreground">Warehouse</label>
            <input
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              defaultValue={draft?.warehouse || "Central"}
              onChange={(e) => setDraft({ ...draft, warehouse: e.target.value })}
            />
          </div>
          <div className="border rounded-lg p-3">
            <h3 className="text-sm font-semibold mb-3">Finished-good lines</h3>
            <div className="space-y-2">
              {(draft?.lines || []).map((line: any, i: number) => (
                <div key={i} className="flex gap-2 items-center">
                  <input
                    className="flex h-10 w-1/3 rounded-md border border-input bg-background px-3 py-2 text-sm"
                    placeholder="Finished-good product ID"
                    defaultValue={line.finishedGoodProductId || ""}
                    onChange={(e) => {
                      const lines = [...(draft?.lines || [])];
                      lines[i] = { ...lines[i], finishedGoodProductId: e.target.value };
                      setDraft({ ...draft, lines });
                    }}
                  />
                  <input
                    className="flex h-10 w-1/6 rounded-md border border-input bg-background px-3 py-2 text-sm"
                    type="number"
                    placeholder="Qty"
                    defaultValue={line.receiptQty || 0}
                    onChange={(e) => {
                      const lines = [...(draft?.lines || [])];
                      lines[i] = { ...lines[i], receiptQty: Number(e.target.value) || 0 };
                      setDraft({ ...draft, lines });
                    }}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const lines = [...(draft?.lines || [])];
                      lines.splice(i, 1);
                      setDraft({ ...draft, lines });
                    }}
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              ))}
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setDraft((d: any) => ({
                    ...d,
                    lines: [
                      ...(d?.lines || []),
                      { lineId: `L${Date.now()}`, receiptQty: 0, scrappedQty: 0 },
                    ],
                  }));
                }}
              >
                <Plus size={14} className="mr-1" /> Add line
              </Button>
            </div>
          </div>
        </form>

        <footer className="border-t border-border bg-[#f4f7fb] px-4 py-3 flex items-center justify-end gap-2 dark:bg-card">
          <Button
            type="button"
            onClick={() => {
              setOpen(false);
              setDraft(null);
            }}
          >
            Cancel
          </Button>
          <Button
            onClick={() => {
              const payload = { ...draft, lines: draft?.lines || [] };
              if (draft.id) {
                api
                  .put<any>(`/production-receipts/${draft.id}`, payload)
                  .then(() => {
                    qc.invalidateQueries({ queryKey: ["productionReceipts"] });
                    toast.success("Receipt updated");
                  })
                  .catch((e: any) => toast.error(e?.message || "Failed"));
              } else {
                createMut.mutate(payload);
              }
              setOpen(false);
            }}
            disabled={createMut.isPending || !draft}
          >
            {draft ? (draft.id ? "Save" : "Create") : "Create"}
          </Button>
        </footer>
      </Dialog>
    </div>
  );
}
