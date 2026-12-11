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
import { Plus, Trash2, Edit3, Settings } from "lucide-react";
import { PageHeader, StatusPill } from "@/components/ledger-ui";
import { Dialog, FooterButtons } from "@/components/dialog";

export const Route = createFileRoute("/app/work-centers")({
  component: WorkCentersPage,
});

type WorkCenter = {
  id: string;
  workCenterNumber: string;
  code: string;
  name: string;
  type: string;
  capacityPerDay: number;
  efficiencyPercent: number;
  costPerHour: number;
  capacityUom: string;
  status: "active" | "inactive";
};

export function WorkCentersPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<any>(null);

  const { data: items = [] } = useQuery({
    queryKey: ["workCenters"],
    queryFn: () => api.get<any[]>("/work-centers"),
  });

  const createMut = useMutation({
    mutationFn: (data: any) => api.post<any>("/work-centers", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workCenters"] });
      setOpen(false);
      setDraft(null);
      toast.success("Work center created");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to create work center"),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) =>
      api.put<any>(`/work-centers/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workCenters"] });
      setOpen(false);
      setDraft(null);
      toast.success("Work center updated");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to update work center"),
  });

  const removeMut = useMutation({
    mutationFn: (id: string) => api.delete(`/work-centers/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workCenters"] });
      toast.success("Work center deleted");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to delete work center"),
  });

  const openCreate = () => {
    setDraft(null);
    setOpen(true);
  };
  const openEdit = (w: WorkCenter) => {
    setDraft({ ...w });
    setOpen(true);
  };

  return (
    <div className="space-y-4 p-4">
      <Toaster />
      <PageHeader
        title="Work Centers"
        description="Production resources and capacities"
        icon={<Settings className="h-5 w-5" />}
        actions={
          <Button onClick={openCreate} disabled={createMut.isPending}>
            <Plus size={18} className="mr-2" /> New Work Center
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Work Centers</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableCell>No.</TableCell>
                  <TableCell className="text-left">Code</TableCell>
                  <TableCell className="text-left">Name</TableCell>
                  <TableCell className="text-center">Type</TableCell>
                  <TableCell className="text-right">Cap./day</TableCell>
                  <TableCell className="text-center">Efficiency</TableCell>
                  <TableCell className="text-right">Cost/hr</TableCell>
                  <TableCell className="text-center">Status</TableCell>
                  <TableCell className="text-right">Actions</TableCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((w: WorkCenter) => (
                  <TableRow key={w.id}>
                    <TableCell className="font-mono">{w.workCenterNumber}</TableCell>
                    <TableCell className="text-left">{w.code}</TableCell>
                    <TableCell className="text-left">{w.name}</TableCell>
                    <TableCell className="text-center text-xs">{w.type}</TableCell>
                    <TableCell className="text-right">{w.capacityPerDay}</TableCell>
                    <TableCell className="text-center">{w.efficiencyPercent}%</TableCell>
                    <TableCell className="text-right">{w.costPerHour}</TableCell>
                    <TableCell>
                      <StatusPill status={w.status} label={w.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center gap-1">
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
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {items.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center text-muted-foreground py-4">
                      No work centers defined.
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
        title={draft ? "Edit Work Center" : "New Work Center"}
      >
        <form className="space-y-4 p-4 max-w-md">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-sm font-medium text-muted-foreground">Code</label>
              <input
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                defaultValue={draft?.code || ""}
                onChange={(e) => setDraft({ ...draft, code: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-muted-foreground">Type</label>
              <select
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                defaultValue={draft?.type || "machine"}
                onChange={(e) => setDraft({ ...draft, type: e.target.value })}
              >
                <option value="machine">Machine</option>
                <option value="labour">Labour</option>
                <option value="subcontract">Subcontract</option>
                <option value="outsourced">Outsourced</option>
              </select>
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-muted-foreground">Name</label>
            <input
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              defaultValue={draft?.name || ""}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-sm font-medium text-muted-foreground">Capacity / day</label>
              <input
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                type="number"
                defaultValue={draft?.capacityPerDay ?? 8}
                onChange={(e) =>
                  setDraft({ ...draft, capacityPerDay: Number(e.target.value) || 0 })
                }
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-muted-foreground">Efficiency %</label>
              <input
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                type="number"
                defaultValue={draft?.efficiencyPercent ?? 100}
                onChange={(e) =>
                  setDraft({ ...draft, efficiencyPercent: Number(e.target.value) || 100 })
                }
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-muted-foreground">Cost / hr</label>
              <input
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                type="number"
                defaultValue={draft?.costPerHour ?? 0}
                onChange={(e) => setDraft({ ...draft, costPerHour: Number(e.target.value) || 0 })}
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-muted-foreground">Description</label>
            <input
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              defaultValue={draft?.description || ""}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            />
          </div>
          {draft.id && (
            <div className="space-y-1">
              <label className="text-sm font-medium text-muted-foreground">Status</label>
              <select
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                defaultValue={draft.status || "active"}
                onChange={(e) => setDraft({ ...draft, status: e.target.value })}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          )}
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
