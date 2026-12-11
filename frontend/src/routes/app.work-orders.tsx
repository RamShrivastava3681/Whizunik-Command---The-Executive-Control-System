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
import {
  Plus,
  Trash2,
  Edit3,
  Play,
  CheckCircle2,
  XCircle,
  Clock,
  PackageCheck,
} from "lucide-react";
import { PageHeader, StatusPill } from "@/components/ledger-ui";
import { Dialog, FooterButtons } from "@/components/dialog";

export const Route = createFileRoute("/app/work-orders")({
  component: WorkOrdersPage,
});

type WorkOrder = {
  id: string;
  woNumber: string;
  productId: string;
  productSku: string | null;
  productName: string | null;
  quantity: number;
  unitOfMeasure: string;
  status: "planned" | "released" | "in_production" | "completed" | "cancelled" | "on_hold";
  source: "manual" | "sales_order" | "mrp";
  plannedStartDate: string | null;
  plannedEndDate: string | null;
  producedQty: number;
  scrappedQty: number;
};

function statusTone(status: string) {
  switch (status) {
    case "completed":
      return "green";
    case "in_production":
      return "blue";
    case "cancelled":
      return "red";
    case "on_hold":
      return "amber";
    default:
      return "grey";
  }
}

export function WorkOrdersPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<any>(null);

  const { data: items = [] } = useQuery({
    queryKey: ["workOrders"],
    queryFn: () => api.get<any[]>("/work-orders"),
  });

  const createMut = useMutation({
    mutationFn: (data: any) => api.post<any>("/work-orders", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workOrders"] });
      setOpen(false);
      setDraft(null);
      toast.success("Work order created");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to create work order"),
  });

  const actionMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: string }) =>
      api.post<any>(`/work-orders/${id}/${action}`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workOrders"] });
      toast.success("Work order updated");
    },
    onError: (e: any) => toast.error(e?.message || "Action failed"),
  });

  const removeMut = useMutation({
    mutationFn: (id: string) => api.delete(`/work-orders/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workOrders"] });
      toast.success("Work order deleted");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to delete work order"),
  });

  const canRelease = (w: WorkOrder) => w.status === "planned";
  const canStart = (w: WorkOrder) => w.status === "released";
  const canComplete = (w: WorkOrder) => w.status === "in_production";
  const canCancel = (w: WorkOrder) => w.status !== "completed" && w.status !== "cancelled";

  const openCreate = () => {
    setDraft(null);
    setOpen(true);
  };
  const openEdit = (w: WorkOrder) => {
    setDraft({ ...w });
    setOpen(true);
  };

  return (
    <div className="space-y-4 p-4">
      <Toaster />
      <PageHeader
        title="Work Orders"
        description="Production orders — release → start → complete"
        icon={<PackageCheck className="h-5 w-5" />}
        actions={
          <Button onClick={openCreate} disabled={createMut.isPending}>
            <Plus size={18} className="mr-2" /> New Work Order
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Work Orders</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableCell>WO No.</TableCell>
                  <TableCell className="text-left">Product</TableCell>
                  <TableCell className="text-center">Qty</TableCell>
                  <TableCell className="text-center">Produced</TableCell>
                  <TableCell className="text-center">Scrapped</TableCell>
                  <TableCell className="text-center">Status</TableCell>
                  <TableCell className="text-center">Actions</TableCell>
                  <TableCell className="text-right">More</TableCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((w: WorkOrder) => (
                  <TableRow key={w.id}>
                    <TableCell className="font-mono">{w.woNumber}</TableCell>
                    <TableCell className="text-left">
                      {w.productName || w.productSku || w.productId}
                    </TableCell>
                    <TableCell className="text-center">{w.quantity}</TableCell>
                    <TableCell className="text-center">{w.producedQty}</TableCell>
                    <TableCell className="text-center">{w.scrappedQty}</TableCell>
                    <TableCell>
                      <StatusPill status={w.status} label={w.status.replace("_", " ")} />
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex gap-1 justify-center">
                        {canRelease(w) && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => actionMut.mutate({ id: w.id, action: "release" })}
                            disabled={actionMut.isPending}
                          >
                            <Clock size={14} /> Release
                          </Button>
                        )}
                        {canStart(w) && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => actionMut.mutate({ id: w.id, action: "start" })}
                            disabled={actionMut.isPending}
                          >
                            <Play size={14} /> Start
                          </Button>
                        )}
                        {canComplete(w) && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => actionMut.mutate({ id: w.id, action: "complete" })}
                            disabled={actionMut.isPending}
                          >
                            <CheckCircle2 size={14} /> Complete
                          </Button>
                        )}
                        {canCancel(w) && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => actionMut.mutate({ id: w.id, action: "cancel" })}
                            disabled={actionMut.isPending}
                          >
                            <XCircle size={14} /> Cancel
                          </Button>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => openEdit(w)}>
                        <Edit3 size={14} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeMut.mutate(w.id)}
                        disabled={removeMut.isPending}
                      >
                        <Trash2 size={14} />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {items.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-muted-foreground py-4">
                      No work orders defined.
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
        title={draft ? "Edit Work Order" : "New Work Order"}
      >
        <form className="space-y-4 p-4 max-w-lg">
          <div className="space-y-1">
            <label className="text-sm font-medium text-muted-foreground">Product ID</label>
            <input
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              defaultValue={draft?.productId || ""}
              onChange={(e) => setDraft({ ...draft, productId: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-muted-foreground">Product name</label>
            <input
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              defaultValue={draft?.productName || ""}
              onChange={(e) => setDraft({ ...draft, productName: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-sm font-medium text-muted-foreground">Quantity</label>
              <input
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                type="number"
                defaultValue={draft?.quantity ?? 1}
                onChange={(e) => setDraft({ ...draft, quantity: Number(e.target.value) || 0 })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-muted-foreground">UoM</label>
              <input
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                defaultValue={draft?.unitOfMeasure || "unit"}
                onChange={(e) => setDraft({ ...draft, unitOfMeasure: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-muted-foreground">Planned start date</label>
            <input
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              type="date"
              defaultValue={draft?.plannedStartDate || ""}
              onChange={(e) => setDraft({ ...draft, plannedStartDate: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-muted-foreground">Planned end date</label>
            <input
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              type="date"
              defaultValue={draft?.plannedEndDate || ""}
              onChange={(e) => setDraft({ ...draft, plannedEndDate: e.target.value })}
            />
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
              const payload = {
                ...draft,
                components: draft?.components || [],
                operations: draft?.operations || [],
              };
              if (draft.id) {
                api
                  .put<any>(`/work-orders/${draft.id}`, payload)
                  .then(() => {
                    qc.invalidateQueries({ queryKey: ["workOrders"] });
                    toast.success("Work order updated");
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
