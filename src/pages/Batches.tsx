import { useState } from "react";
import { BookOpen, Plus, Users, IndianRupee, Clock, GraduationCap } from "lucide-react";
import { useBatches, type BatchInput } from "@/hooks/useBatches";
import { formatINR } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import type { Batch } from "@/hooks/useBatches";

function BatchForm({ batch, onSubmit, onClose, loading }: { batch?: Batch; onSubmit: (d: BatchInput) => void; onClose: () => void; loading?: boolean }) {
  const [form, setForm] = useState<BatchInput>({
    name: batch?.name ?? "",
    subject: batch?.subject ?? "",
    schedule: batch?.schedule ?? "",
    teacher_name: batch?.teacher_name ?? "",
    monthly_fee: batch?.monthly_fee ?? 0,
  });
  const set = (key: keyof BatchInput, val: unknown) => setForm((p) => ({ ...p, [key]: val }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.subject.trim() || !form.schedule.trim()) return;
    onSubmit(form);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label>Batch Name *</Label>
        <Input value={form.name} onChange={(e) => set("name", e.target.value)} required placeholder="e.g. Class 10 Maths" data-testid="input-batch-name" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Subject *</Label>
          <Input value={form.subject} onChange={(e) => set("subject", e.target.value)} required placeholder="e.g. Mathematics" data-testid="input-batch-subject" />
        </div>
        <div className="space-y-1.5">
          <Label>Teacher Name</Label>
          <Input value={form.teacher_name ?? ""} onChange={(e) => set("teacher_name", e.target.value)} placeholder="Optional" data-testid="input-batch-teacher" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Schedule *</Label>
        <Input value={form.schedule} onChange={(e) => set("schedule", e.target.value)} required placeholder="e.g. Mon/Wed/Fri 6–7pm" data-testid="input-batch-schedule" />
      </div>
      <div className="space-y-1.5">
        <Label>Monthly Fee (₹) *</Label>
        <Input
          inputMode="numeric"
          placeholder="e.g. 2000"
          value={form.monthly_fee === 0 ? "" : String(form.monthly_fee)}
          onChange={(e) => set("monthly_fee", Number(e.target.value.replace(/[^0-9]/g, "")) || 0)}
          required
          className="[appearance:textfield]"
          data-testid="input-batch-fee"
        />
      </div>
      <DialogFooter>
        <Button variant="outline" type="button" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={loading} data-testid="button-batch-save">
          {loading ? "Saving..." : batch ? "Update" : "Create Batch"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export default function Batches() {
  const { batches, loading, createBatch, updateBatch, deleteBatch } = useBatches();
  const [showModal, setShowModal] = useState(false);
  const [editBatch, setEditBatch] = useState<Batch | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<Batch | null>(null);

  const handleSubmit = async (data: BatchInput) => {
    setSaving(true);
    if (editBatch) await updateBatch(editBatch.id, data);
    else await createBatch(data);
    setSaving(false);
    setShowModal(false);
    setEditBatch(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight">Batches</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{batches.length} batch{batches.length !== 1 ? "es" : ""}</p>
        </div>
        <Button onClick={() => { setEditBatch(null); setShowModal(true); }} data-testid="button-add-batch">
          <Plus className="w-4 h-4 mr-1.5" /> Add Batch
        </Button>
      </div>

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-48 rounded-xl" />)}
        </div>
      ) : batches.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground gap-3">
          <BookOpen className="w-12 h-12 opacity-20" />
          <p className="font-medium text-base">No batches yet</p>
          <p className="text-sm text-center">Create your first batch to start managing students.</p>
          <Button onClick={() => setShowModal(true)}>Create Batch</Button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {batches.map((b) => (
            <div key={b.id} className="bg-card border border-card-border rounded-xl shadow-sm hover:shadow-md transition-shadow p-5 flex flex-col gap-3" data-testid={`card-batch-${b.id}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-foreground text-base leading-tight">{b.name}</h3>
                  <p className="text-sm text-muted-foreground mt-0.5">{b.subject}</p>
                </div>
                <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <GraduationCap className="w-4.5 h-4.5 text-primary" />
                </div>
              </div>

              <div className="space-y-1.5 flex-1">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="truncate">{b.schedule}</span>
                </div>
                {b.teacher_name && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Users className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="truncate">{b.teacher_name}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border">
                <div className="flex items-center gap-1 text-sm">
                  <IndianRupee className="w-3.5 h-3.5 text-green-600" />
                  <span className="font-semibold text-foreground">{formatINR(b.monthly_fee)}</span>
                  <span className="text-muted-foreground text-xs">/mo</span>
                </div>
                <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
                  {b.student_count ?? 0} student{(b.student_count ?? 0) !== 1 ? "s" : ""}
                </span>
              </div>

              <div className="flex gap-2">
                <Button size="sm" variant="outline" className="flex-1 h-8 text-xs" onClick={() => { setEditBatch(b); setShowModal(true); }} data-testid={`button-edit-batch-${b.id}`}>Edit</Button>
                <Button size="sm" variant="outline" className="flex-1 h-8 text-xs text-destructive border-destructive/30 hover:bg-destructive/5" onClick={() => setDeleteConfirm(b)} data-testid={`button-delete-batch-${b.id}`}>Delete</Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={showModal} onOpenChange={(o) => { if (!o) { setShowModal(false); setEditBatch(null); } }}>
        <DialogContent className="max-w-md mx-4">
          <DialogHeader><DialogTitle>{editBatch ? "Edit Batch" : "Create Batch"}</DialogTitle></DialogHeader>
          <BatchForm batch={editBatch ?? undefined} onSubmit={handleSubmit} onClose={() => { setShowModal(false); setEditBatch(null); }} loading={saving} />
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteConfirm} onOpenChange={(o) => !o && setDeleteConfirm(null)}>
        <DialogContent className="max-w-sm mx-4">
          <DialogHeader><DialogTitle>Delete Batch</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            Are you sure you want to delete <strong>{deleteConfirm?.name}</strong>? Students in this batch will be unassigned.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteConfirm(null)}>Cancel</Button>
            <Button variant="destructive" onClick={async () => { if (deleteConfirm) { await deleteBatch(deleteConfirm.id); setDeleteConfirm(null); } }} data-testid="button-confirm-delete">Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
