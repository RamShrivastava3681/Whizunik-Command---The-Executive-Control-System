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
import { Plus, Trash2, Edit3, RouteIcon } from "lucide-react";
import { PageHeader, StatusPill } from "@/components/ledger-ui";
import { Dialog, FooterButtons } from "@/components/dialog";

export const Route = createFileRoute("/app/routings")({
  component: RoutingsPage,
});

type Routing = {
  id: string;
  routingNumber: string;
  productId: string;
  productSku: string | null;
  productName: string | null;
  version: string;
  status: "draft" | "active" | "obsolete";
  isDefault: boolean;
  operations: Array<{ operationNo: number; operationName: string; workCenterName: string | null }>;
};

export function RoutingsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<any>(null);

  const { data: items = [] } = useQuery({
    queryKey: ["routings"],
    queryFn: () => api.get<any[]>("/routings"),
  });

  const createMut = useMutation({
    mutationFn: (data: any) => api.post<any>("/routings", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["routings"] });
      setOpen(false);
      setDraft(null);
      toast.success("Routing created");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to create routing"),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api.put<any>(`/routings/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["routings"] });
      setOpen(false);
      setDraft(null);
      toast.success("Routing updated");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to update routing"),
  });

  const removeMut = useMutation({
    mutationFn: (id: string) => api.delete(`/routings/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["routings"] });
      toast.success("Routing deleted");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to delete routing"),
  });

  const openCreate = () => {
    setDraft(null);
    setOpen(true);
  };
  const openEdit = (r: Routing) => {
    setDraft({ ...r });
    setOpen(true);
  };

  return (
    <div className="space-y-4 p-4">
      <Toaster />
      <PageHeader
        title="Routings"
        description="Production operation sequences per product"
        icon={<RouteIcon className="h-5 w-5" />}
        actions={
          <Button onClick={openCreate} disabled={createMut.isPending}>
            <Plus size={18} className="mr-2" /> New Routing
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Routings</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableCell>No.</TableCell>
                  <TableCell className="text-left">Product</TableCell>
                  <TableCell className="text-center">Version</TableCell>
                  <TableCell className="text-center">Operations</TableCell>
                  <TableCell className="text-center">Status</TableCell>
                  <TableCell className="text-right">Actions</TableCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((r: Routing) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono">{r.routingNumber}</TableCell>
                    <TableCell className="text-left">
                      {r.productName || r.productSku || r.productId}
                    </TableCell>
                    <TableCell className="text-center">{r.version}</TableCell>
                    <TableCell className="text-center">{r.operations.length}</TableCell>
                    <TableCell>
                      <StatusPill
                        status={r.status}
                        label={r.isDefault ? `${r.status} (default)` : r.status}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center gap-1">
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
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {items.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-4">
                      No routings defined.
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
        title={draft ? "Edit Routing" : "New Routing"}
      >
        <form className="space-y-4 p-4 max-w-md">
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
          <div className="space-y-1">
            <label className="text-sm font-medium text-muted-foreground">Version</label>
            <input
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              defaultValue={draft?.version || "1.0"}
              onChange={(e) => setDraft({ ...draft, version: e.target.value })}
            />
          </div>
          {draft.id && (
            <div className="space-y-1">
              <label className="text-sm font-medium text-muted-foreground">Status</label>
              <select
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                defaultValue={draft.status || "draft"}
                onChange={(e) => setDraft({ ...draft, status: e.target.value })}
              >
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="obsolete">Obsolete</option>
              </select>
            </div>
          )}
          <div className="space-y-1">
            <label className="text-sm font-medium text-muted-foreground">Description</label>
            <input
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              defaultValue={draft?.description || ""}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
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
              if (draft.id) {
                updateMut.mutate({ id: draft.id, data: draft });
              } else {
                createMut.mutate(draft);
              }
              setOpen(false);
            }}
            disabled={createMut.isPending || updateMut.isPending || !draft}
          >
            {draft ? (draft.id ? "Save" : "Create") : "Create"}
          </Button>
        </footer>
      </Dialog>
    </div>
  );
}
