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
import { Plus, Trash2, Edit3, RefreshCw, XCircle } from "lucide-react";
import { PageHeader, StatusPill } from "@/components/ledger-ui";
import { Dialog, FooterButtons } from "@/components/dialog";

export const Route = createFileRoute("/app/material-issues")({
  component: MaterialIssuesPage,
});

type MaterialIssue = {
  id: string;
  issueNumber: string;
  workOrderId: string;
  woNumber: string | null;
  productName: string | null;
  warehouse: string | null;
  issueDate: string;
  status: "draft" | "confirmed" | "cancelled";
  lines: Array<{ componentName: string; requiredQty: number; issueQty: number }>;
};

export function MaterialIssuesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<any>(null);

  const { data: items = [] } = useQuery({
    queryKey: ["materialIssues"],
    queryFn: () => api.get<any[]>("/material-issues"),
  });

  const createMut = useMutation({
    mutationFn: (data: any) => api.post<any>("/material-issues", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["materialIssues"] });
      setOpen(false);
      setDraft(null);
      toast.success("Material issue created");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to create issue"),
  });

  const actionMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "confirm" | "cancel" }) =>
      api.post<any>(`/material-issues/${id}/${action}`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["materialIssues"] });
      toast.success("Issue updated");
    },
    onError: (e: any) => toast.error(e?.message || "Action failed"),
  });

  const removeMut = useMutation({
    mutationFn: (id: string) => api.delete(`/material-issues/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["materialIssues"] });
      toast.success("Issue deleted");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to delete issue"),
  });

  const openCreate = () => {
    setDraft(null);
    setOpen(true);
  };
  const openEdit = (m: MaterialIssue) => {
    setDraft({ ...m });
    setOpen(true);
  };

  return (
    <div className="space-y-4 p-4">
      <Toaster />
      <PageHeader
        title="Material Issues"
        description="Issue components to production (stock out)"
        icon={<RefreshCw className="h-5 w-5" />}
        actions={
          <Button onClick={openCreate} disabled={createMut.isPending}>
            <Plus size={18} className="mr-2" /> New Issue
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Material Issues</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableCell>Issue No.</TableCell>
                  <TableCell className="text-left">Work Order</TableCell>
                  <TableCell className="text-left">Product</TableCell>
                  <TableCell className="text-center">Lines</TableCell>
                  <TableCell className="text-center">Status</TableCell>
                  <TableCell className="text-right">Actions</TableCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((m: MaterialIssue) => (
                  <TableRow key={m.id}>
                    <TableCell className="font-mono">{m.issueNumber}</TableCell>
                    <TableCell className="text-left">{m.woNumber || m.workOrderId}</TableCell>
                    <TableCell className="text-left">{m.productName || "—"}</TableCell>
                    <TableCell className="text-center">{m.lines.length}</TableCell>
                    <TableCell>
                      <StatusPill status={m.status} label={m.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center gap-1">
                        {m.status === "draft" && (
                          <>
                            <Button variant="ghost" size="sm" onClick={() => openEdit(m)}>
                              <Edit3 size={14} />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => removeMut.mutate(m.id)}
                              disabled={removeMut.isPending}
                            >
                              <Trash2 size={14} />
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => actionMut.mutate({ id: m.id, action: "confirm" })}
                              disabled={actionMut.isPending}
                            >
                              <RefreshCw size={14} /> Confirm
                            </Button>
                          </>
                        )}
                        {m.status === "confirmed" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => actionMut.mutate({ id: m.id, action: "cancel" })}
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
                      No material issues.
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
        title={draft ? "Edit Material Issue" : "New Material Issue"}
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
            <h3 className="text-sm font-semibold mb-3">Component lines</h3>
            <div className="space-y-2">
              {(draft?.lines || []).map((line: any, i: number) => (
                <div key={i} className="flex gap-2 items-center">
                  <input
                    className="flex h-10 w-1/3 rounded-md border border-input bg-background px-3 py-2 text-sm"
                    placeholder="Component product ID"
                    defaultValue={line.componentProductId || ""}
                    onChange={(e) => {
                      const lines = [...(draft?.lines || [])];
                      lines[i] = { ...lines[i], componentProductId: e.target.value };
                      setDraft({ ...draft, lines });
                    }}
                  />
                  <input
                    className="flex h-10 w-1/6 rounded-md border border-input bg-background px-3 py-2 text-sm"
                    type="number"
                    placeholder="Qty"
                    defaultValue={line.issueQty || 0}
                    onChange={(e) => {
                      const lines = [...(draft?.lines || [])];
                      lines[i] = { ...lines[i], issueQty: Number(e.target.value) || 0 };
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
                    lines: [...(d?.lines || []), { lineId: `L${Date.now()}`, issueQty: 0 }],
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
                  .put<any>(`/material-issues/${draft.id}`, payload)
                  .then(() => {
                    qc.invalidateQueries({ queryKey: ["materialIssues"] });
                    toast.success("Issue updated");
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
