import { createFileRoute, useNavigate } from "@tanstack/react-router";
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
import { Plus, Trash2, Edit3, RefreshCw } from "lucide-react";
import { PageHeader, StatusPill } from "@/components/ledger-ui";
import { Dialog, DialogWithStickyFooter, FooterButtons } from "@/components/dialog";

export const Route = createFileRoute("/app/boms")({
  component: BomsPage,
});

type Bom = {
  id: string;
  bomNumber: string;
  productId: string;
  productSku: string | null;
  productName: string | null;
  version: string;
  status: "draft" | "active" | "obsolete";
  isDefault: boolean;
  lines: Array<{
    lineId: string;
    lineNo: number;
    componentProductId: string | null;
    componentSku: string | null;
    componentName: string;
    quantityPerUnit: number;
    unitOfMeasure: string;
    scrapPercent: number;
  }>;
  createdAt: string;
};

export function BomsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<any>(null);

  const { data: boms = [], isLoading } = useQuery({
    queryKey: ["boms"],
    queryFn: () => api.get<any[]>("/boms"),
  });

  const createMut = useMutation({
    mutationFn: (data: any) => api.post<any>("/boms", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["boms"] });
      setOpen(false);
      setDraft(null);
      toast.success("BOM created");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to create BOM"),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api.put<any>(`/boms/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["boms"] });
      setOpen(false);
      setEditingId(null);
      setDraft(null);
      toast.success("BOM updated");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to update BOM"),
  });

  const removeMut = useMutation({
    mutationFn: (id: string) => api.delete(`/boms/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["boms"] });
      toast.success("BOM deleted");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to delete BOM"),
  });

  const activateMut = useMutation({
    mutationFn: (id: string) => api.post<any>(`/boms/${id}/activate`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["boms"] });
      toast.success("BOM activated");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to activate BOM"),
  });

  const openCreate = () => {
    setDraft(null);
    setOpen(true);
  };
  const openEdit = (id: string) => {
    const b = boms.find((x: Bom) => x.id === id);
    setDraft(
      b
        ? { ...b, lines: b.lines.map((l: any) => ({ ...l, lineId: l.lineId || `L${Date.now()}` })) }
        : null,
    );
    setEditingId(id);
    setOpen(true);
  };

  return (
    <div className="space-y-4 p-4">
      <Toaster />
      <PageHeader
        title="Bill of Materials"
        description="Define component structure for finished goods"
        icon={<Plus className="h-5 w-5" />}
        actions={
          <Button onClick={openCreate} disabled={createMut.isPending}>
            <Plus size={18} className="mr-2" /> New BOM
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>BOMs</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableCell>BOM No.</TableCell>
                  <TableCell className="text-left">Product</TableCell>
                  <TableCell className="text-center">Version</TableCell>
                  <TableCell className="text-center">Lines</TableCell>
                  <TableCell className="text-center">Status</TableCell>
                  <TableCell className="text-right">Actions</TableCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {boms.map((b: Bom) => (
                  <TableRow key={b.id}>
                    <TableCell className="font-mono">{b.bomNumber}</TableCell>
                    <TableCell className="text-left">
                      {b.productName || b.productSku || b.productId}
                    </TableCell>
                    <TableCell className="text-center">{b.version}</TableCell>
                    <TableCell className="text-center">{b.lines.length}</TableCell>
                    <TableCell>
                      <StatusPill
                        status={b.status}
                        label={b.isDefault ? `${b.status} (default)` : b.status}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(b.id)}>
                          <Edit3 size={14} />
                        </Button>
                        {b.status === "draft" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => activateMut.mutate(b.id)}
                            disabled={activateMut.isPending}
                          >
                            Activate
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeMut.mutate(b.id)}
                          disabled={removeMut.isPending}
                        >
                          <Trash2 size={14} />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {boms.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-4">
                      No BOMs defined yet.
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
          setEditingId(null);
        }}
        title={editingId ? "Edit BOM" : "New BOM"}
        subtitle={
          editingId
            ? "Change version, effective dates, or component lines."
            : "Select the finished-good product and its component lines."
        }
      >
        <form className="space-y-4 p-4 max-w-2xl">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-sm font-medium text-muted-foreground">
                Finished-good product ID
              </label>
              <input
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                defaultValue={
                  editingId ? boms.find((b) => b.id === editingId)?.productId || "" : ""
                }
                disabled={!!editingId}
                onChange={(e) => {
                  setDraft((d: any) => ({ ...d, productId: e.target.value }));
                }}
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-muted-foreground">
                Version (e.g. 1.0)
              </label>
              <input
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                defaultValue={
                  editingId ? boms.find((b) => b.id === editingId)?.version || "1.0" : "1.0"
                }
                onChange={(e) => {
                  setDraft((d: any) => ({ ...d, version: e.target.value }));
                }}
              />
            </div>
          </div>

          <div className="border rounded-lg p-3">
            <h3 className="text-sm font-semibold mb-3">Component lines</h3>
            <div className="space-y-2">
              {(draft?.lines || []).map((line: any, i: number) => (
                <div key={line.lineId || i} className="flex gap-2 items-center">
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
                    className="flex h-10 w-1/4 rounded-md border border-input bg-background px-3 py-2 text-sm"
                    placeholder="Qty per unit"
                    type="number"
                    defaultValue={line.quantityPerUnit || 1}
                    onChange={(e) => {
                      const lines = [...(draft?.lines || [])];
                      lines[i] = { ...lines[i], quantityPerUnit: Number(e.target.value) || 0 };
                      setDraft({ ...draft, lines });
                    }}
                  />
                  <input
                    className="flex h-10 w-1/4 rounded-md border border-input bg-background px-3 py-2 text-sm"
                    placeholder="UoM"
                    defaultValue={line.unitOfMeasure || "unit"}
                    onChange={(e) => {
                      const lines = [...(draft?.lines || [])];
                      lines[i] = { ...lines[i], unitOfMeasure: e.target.value };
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
                      {
                        lineId: `L${Date.now()}`,
                        lineNo: (d?.lines?.length || 0) + 1,
                        quantityPerUnit: 1,
                        unitOfMeasure: "unit",
                      },
                    ],
                  }));
                }}
              >
                <Plus size={14} className="mr-1" /> Add line
              </Button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-muted-foreground block mb-1">Notes</label>
            <textarea
              className="flex h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none"
              defaultValue={editingId ? boms.find((b) => b.id === editingId)?.notes || "" : ""}
              onChange={(e) => setDraft((d: any) => ({ ...d, notes: e.target.value }))}
            />
          </div>
        </form>

        <footer className="border-t border-border bg-[#f4f7fb] px-4 py-3 flex items-center justify-end gap-2 dark:bg-card">
          <Button
            type="button"
            onClick={() => {
              setOpen(false);
              setDraft(null);
              setEditingId(null);
            }}
          >
            Cancel
          </Button>
          <Button
            onClick={() => {
              const payload = { ...draft, lines: draft?.lines || [] };
              if (editingId) {
                updateMut.mutate({ id: editingId, data: payload });
              } else {
                createMut.mutate(payload);
              }
              setOpen(false);
            }}
            disabled={createMut.isPending || updateMut.isPending || !draft}
          >
            {editingId ? "Save changes" : "Create BOM"}
          </Button>
        </footer>
      </Dialog>
    </div>
  );
}
