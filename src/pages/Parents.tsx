import { useState } from "react";
import { Heart, Plus, ChevronDown, ChevronUp, MessageCircle, IndianRupee, Link as LinkIcon, Copy, Search, CheckSquare, Square, Trash2 } from "lucide-react";
import { useParents, type ParentInput } from "@/hooks/useParents";
import { useNotifications } from "@/hooks/useNotifications";
import { formatINR, whatsappLink, currentMonthStart } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import type { Parent } from "@/hooks/useParents";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";

const ITEMS_PER_PAGE = 10;

interface ParentFormProps {
  parent?: Parent;
  onSubmit: (data: ParentInput) => void;
  onClose: () => void;
  loading?: boolean;
}

function ParentForm({ parent, onSubmit, onClose, loading }: ParentFormProps) {
  const [form, setForm] = useState<ParentInput>({
    name: parent?.name ?? "",
    phone: parent?.phone ?? "",
    email: parent?.email ?? "",
    whatsapp_opt_in: parent?.whatsapp_opt_in ?? true,
  });
  const set = (key: keyof ParentInput, val: unknown) => setForm((p) => ({ ...p, [key]: val }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) return;
    onSubmit(form);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label>Full Name *</Label>
        <Input value={form.name} onChange={(e) => set("name", e.target.value)} required data-testid="input-parent-name" />
      </div>
      <div className="space-y-1.5">
        <Label>Phone * (+91)</Label>
        <div className="flex">
          <span className="flex items-center px-3 border border-r-0 border-input rounded-l-md bg-muted text-sm text-muted-foreground">+91</span>
          <Input
            value={form.phone}
            onChange={(e) => set("phone", e.target.value.replace(/\D/g, "").slice(0, 10))}
            required
            className="rounded-l-none"
            placeholder="10-digit number"
            data-testid="input-parent-phone"
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Email</Label>
        <Input type="email" value={form.email ?? ""} onChange={(e) => set("email", e.target.value)} data-testid="input-parent-email" />
      </div>
      <div className="flex items-center gap-2.5">
        <Checkbox
          id="whatsapp_opt_in"
          checked={form.whatsapp_opt_in}
          onCheckedChange={(c) => set("whatsapp_opt_in", !!c)}
          data-testid="checkbox-whatsapp"
        />
        <Label htmlFor="whatsapp_opt_in" className="font-normal cursor-pointer">WhatsApp notifications opted in</Label>
      </div>
      <DialogFooter>
        <Button variant="outline" type="button" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={loading} data-testid="button-parent-save">
          {loading ? "Saving..." : parent ? "Update" : "Add Parent"}
        </Button>
      </DialogFooter>
    </form>
  );
}

type Child = { id: string; name: string; batch_id: string | null; batches?: { name: string } | null };

function sharePortalLink(parent: Parent) {
  const token = (parent as Parent & { portal_token?: string }).portal_token;
  if (!token) {
    toast.error("Portal link not available. Run the portal SQL migration first.");
    return;
  }
  const base = window.location.origin + (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  const url = `${base}/parent-portal/${token}`;
  navigator.clipboard.writeText(url).then(() => {
    toast.success("Portal link copied! Share this with the parent via WhatsApp.");
  }).catch(() => {
    toast.info(`Portal link: ${url}`);
  });
}

function sendPortalViaWhatsApp(parent: Parent) {
  const token = (parent as Parent & { portal_token?: string }).portal_token;
  if (!token) { toast.error("Portal link not available."); return; }
  const base = window.location.origin + (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  const url = `${base}/parent-portal/${token}`;
  const msg = `Hi ${parent.name}, here is your child's progress portal link from coachOS: ${url}\n\nYou can see attendance and fee history here.`;
  window.open(whatsappLink(parent.phone, msg), "_blank");
}

function ParentRow({ parent, onEdit, onDelete, logNotification, selected, onToggle }: {
  parent: Parent;
  onEdit: () => void;
  onDelete: () => void;
  logNotification: ReturnType<typeof useNotifications>["logNotification"];
  selected: boolean;
  onToggle: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const hasPortalToken = !!(parent as Parent & { portal_token?: string }).portal_token;

  const sendFeeReminder = async (child: Child) => {
    setSendingId(child.id + "-fee");
    try {
      const monthStart = currentMonthStart();
      const { data: feeData } = await supabase
        .from("fees")
        .select("amount_due, amount_paid")
        .eq("student_id", child.id)
        .eq("month", monthStart)
        .single();

      const amountDue = feeData ? feeData.amount_due - feeData.amount_paid : 0;
      const month = new Date().toLocaleDateString("en-IN", { month: "long", year: "numeric" });
      const amountStr = amountDue > 0 ? formatINR(amountDue) : "the outstanding amount";
      const msg = `Dear ${parent.name}, ${child.name}'s fee of ${amountStr} for ${month} is due. Please pay at the earliest. - coachOS`;

      window.open(whatsappLink(parent.phone, msg), "_blank");
      await logNotification({
        student_id: child.id,
        parent_id: parent.id,
        type: "fee_reminder",
        channel: "whatsapp",
        message_body: msg,
      });
      toast.success("Fee reminder sent");
    } finally {
      setSendingId(null);
    }
  };

  const sendAttendanceAlert = async (child: Child) => {
    setSendingId(child.id + "-att");
    try {
      const batchName = (child.batches as { name: string } | null)?.name ?? "your batch";
      const todayISO = new Date().toISOString().split("T")[0];
      const today = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
      const { data: attData } = await supabase
        .from("attendance")
        .select("status")
        .eq("student_id", child.id)
        .eq("date", todayISO)
        .single();

      const status = attData?.status ?? "absent";
      const msg = `Dear ${parent.name}, ${child.name} was ${status} today (${today}) in ${batchName}. - coachOS`;

      window.open(whatsappLink(parent.phone, msg), "_blank");
      await logNotification({
        student_id: child.id,
        parent_id: parent.id,
        type: "attendance_alert",
        channel: "whatsapp",
        message_body: msg,
      });
      toast.success("Attendance alert sent");
    } finally {
      setSendingId(null);
    }
  };

  return (
    <>
      <tr className={`hover:bg-muted/20 transition-colors ${selected ? "bg-primary/5" : ""}`} data-testid={`row-parent-${parent.id}`}>
        <td className="px-4 py-3 w-9">
          <button onClick={onToggle} className="text-muted-foreground hover:text-foreground transition-colors">
            {selected ? <CheckSquare className="w-4 h-4 text-primary" /> : <Square className="w-4 h-4" />}
          </button>
        </td>
        <td className="px-4 py-3">
          <button
            onClick={() => setExpanded(!expanded)}
            className="font-medium text-primary hover:underline text-left flex items-center gap-1"
          >
            {parent.name}
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </td>
        <td className="px-4 py-3 text-muted-foreground text-sm">{parent.phone}</td>
        <td className="px-4 py-3 text-muted-foreground text-sm hidden md:table-cell">{parent.email ?? "—"}</td>
        <td className="px-4 py-3 hidden sm:table-cell">
          <span className="text-sm font-medium">{parent.child_count ?? 0}</span>
        </td>
        <td className="px-4 py-3 hidden lg:table-cell">
          <Badge variant={parent.whatsapp_opt_in ? "default" : "outline"} className="text-xs">
            {parent.whatsapp_opt_in ? "Opted In" : "Opted Out"}
          </Badge>
        </td>
        <td className="px-4 py-3 text-right">
          <div className="flex items-center justify-end gap-1">
            {hasPortalToken && (
              <button
                onClick={() => sharePortalLink(parent)}
                className="p-1.5 rounded-md text-primary hover:bg-primary/10 transition-colors"
                title="Copy parent portal link"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            )}
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={onEdit}>Edit</Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs text-destructive hover:text-destructive" onClick={onDelete}>Delete</Button>
          </div>
        </td>
      </tr>

      {expanded && (
        <tr>
          <td colSpan={7} className="bg-muted/20 border-t border-border px-3 py-3 sm:px-5">
            {/* Portal link row */}
            {hasPortalToken && (
              <div className="mb-3 p-3 rounded-lg border border-primary/20 bg-primary/5 flex items-center gap-3 flex-wrap">
                <LinkIcon className="w-4 h-4 text-primary flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-foreground">Parent Portal</p>
                  <p className="text-xs text-muted-foreground">Share a private link where {parent.name} can view their child's attendance & fees</p>
                </div>
                <div className="flex gap-2 flex-shrink-0">
                  <Button size="sm" variant="outline" className="h-7 text-xs border-primary/30 text-primary" onClick={() => sharePortalLink(parent)}>
                    <Copy className="w-3 h-3 mr-1" /> Copy Link
                  </Button>
                  <Button size="sm" variant="outline" className="h-7 text-xs border-green-300 text-green-700 hover:bg-green-50" onClick={() => sendPortalViaWhatsApp(parent)}>
                    <MessageCircle className="w-3 h-3 mr-1" /> Send via WA
                  </Button>
                </div>
              </div>
            )}

            {(parent.children?.length ?? 0) === 0 ? (
              <p className="text-sm text-muted-foreground py-1">No children linked</p>
            ) : (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Children</p>
                {parent.children?.map((child) => (
                  <div key={child.id} className="p-3 bg-card rounded-lg border border-border">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{child.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {(child.batches as { name: string } | null)?.name ?? "No batch assigned"}
                        </p>
                      </div>
                    </div>
                    {parent.whatsapp_opt_in && (
                      <div className="flex flex-wrap gap-2 mt-2.5">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs flex-1 sm:flex-none"
                          disabled={sendingId === child.id + "-fee"}
                          onClick={() => sendFeeReminder(child)}
                          data-testid={`button-fee-reminder-${child.id}`}
                        >
                          <IndianRupee className="w-3 h-3 mr-1" />
                          {sendingId === child.id + "-fee" ? "Sending..." : "Fee Reminder"}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs flex-1 sm:flex-none"
                          disabled={sendingId === child.id + "-att"}
                          onClick={() => sendAttendanceAlert(child)}
                          data-testid={`button-attendance-alert-${child.id}`}
                        >
                          <MessageCircle className="w-3 h-3 mr-1" />
                          {sendingId === child.id + "-att" ? "Sending..." : "Attendance Alert"}
                        </Button>
                      </div>
                    )}
                    {!parent.whatsapp_opt_in && (
                      <p className="text-xs text-muted-foreground mt-2">WhatsApp notifications opted out</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

export default function Parents() {
  const { parents, loading, createParent, updateParent, deleteParent } = useParents();
  const { logNotification } = useNotifications();
  const [showModal, setShowModal] = useState(false);
  const [editParent, setEditParent] = useState<Parent | null>(null);
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showBulkDelete, setShowBulkDelete] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const filtered = search
    ? parents.filter((p) => {
        const q = search.toLowerCase();
        return p.name.toLowerCase().includes(q) || p.phone.includes(q) || (p.email ?? "").toLowerCase().includes(q);
      })
    : parents;

  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
  const paginated = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const allPageSelected = paginated.length > 0 && paginated.every((p) => selected.has(p.id));
  const somePageSelected = paginated.some((p) => selected.has(p.id));

  const toggleAll = () => {
    if (allPageSelected) {
      setSelected((prev) => { const next = new Set(prev); paginated.forEach((p) => next.delete(p.id)); return next; });
    } else {
      setSelected((prev) => { const next = new Set(prev); paginated.forEach((p) => next.add(p.id)); return next; });
    }
  };

  const toggleOne = (id: string) => {
    setSelected((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  };

  const handleBulkDelete = async () => {
    setBulkDeleting(true);
    const ids = Array.from(selected);
    const { error } = await supabase.from("parents").delete().in("id", ids);
    setBulkDeleting(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`${ids.length} parent${ids.length !== 1 ? "s" : ""} deleted`);
    setSelected(new Set());
    setShowBulkDelete(false);
  };

  const handleSubmit = async (data: ParentInput) => {
    setSaving(true);
    if (editParent) await updateParent(editParent.id, data);
    else await createParent(data);
    setSaving(false);
    setShowModal(false);
    setEditParent(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight">Parents</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {search ? `${filtered.length} of ${parents.length}` : parents.length} parent{parents.length !== 1 ? "s" : ""}
          </p>
        </div>
        <Button onClick={() => { setEditParent(null); setShowModal(true); }} data-testid="button-add-parent">
          <Plus className="w-4 h-4 mr-1.5" /> Add Parent
        </Button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Search by name, phone or email..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="pl-9"
        />
      </div>

      {selected.size > 0 && (
        <div className="flex items-center gap-3 px-4 py-2.5 rounded-lg bg-primary/5 border border-primary/20">
          <span className="text-sm font-medium text-primary">{selected.size} selected</span>
          <div className="flex-1" />
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs border-destructive/30 text-destructive hover:bg-destructive/5"
            onClick={() => setShowBulkDelete(true)}
          >
            <Trash2 className="w-3.5 h-3.5 mr-1.5" />
            Delete
          </Button>
          <Button size="sm" variant="ghost" className="h-7 text-xs text-muted-foreground" onClick={() => setSelected(new Set())}>
            Clear
          </Button>
        </div>
      )}

      <div className="rounded-xl border border-card-border bg-card shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-4 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
          </div>
        ) : parents.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-muted-foreground gap-3">
            <Heart className="w-10 h-10 opacity-20" />
            <p className="font-medium">No parents added yet</p>
            <Button variant="outline" size="sm" onClick={() => setShowModal(true)}>Add Parent</Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[320px]">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="px-4 py-3 w-9">
                    <button onClick={toggleAll} className="text-muted-foreground hover:text-foreground transition-colors">
                      {allPageSelected
                        ? <CheckSquare className="w-4 h-4 text-primary" />
                        : somePageSelected
                          ? <CheckSquare className="w-4 h-4 text-primary/50" />
                          : <Square className="w-4 h-4" />}
                    </button>
                  </th>
                  <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Name</th>
                  <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Phone</th>
                  <th className="text-left px-4 py-3 font-semibold text-muted-foreground hidden md:table-cell">Email</th>
                  <th className="text-left px-4 py-3 font-semibold text-muted-foreground hidden sm:table-cell">Children</th>
                  <th className="text-left px-4 py-3 font-semibold text-muted-foreground hidden lg:table-cell">WhatsApp</th>
                  <th className="text-right px-4 py-3 font-semibold text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paginated.map((p) => (
                  <ParentRow
                    key={p.id}
                    parent={p}
                    onEdit={() => { setEditParent(p); setShowModal(true); }}
                    onDelete={() => deleteParent(p.id)}
                    logNotification={logNotification}
                    selected={selected.has(p.id)}
                    onToggle={() => toggleOne(p.id)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-muted/20">
            <p className="text-xs text-muted-foreground">Page {page} of {totalPages}</p>
            <div className="flex gap-1">
              <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)} className="h-7 text-xs">Prev</Button>
              <Button size="sm" variant="outline" disabled={page === totalPages} onClick={() => setPage(page + 1)} className="h-7 text-xs">Next</Button>
            </div>
          </div>
        )}
      </div>

      <Dialog open={showBulkDelete} onOpenChange={(o) => !o && setShowBulkDelete(false)}>
        <DialogContent className="max-w-sm mx-4">
          <DialogHeader><DialogTitle>Delete {selected.size} Parent{selected.size !== 1 ? "s" : ""}?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            This will permanently delete <strong>{selected.size} parent{selected.size !== 1 ? "s" : ""}</strong>. Students linked to them will lose their parent link. This cannot be undone.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowBulkDelete(false)}>Cancel</Button>
            <Button variant="destructive" disabled={bulkDeleting} onClick={handleBulkDelete}>
              {bulkDeleting ? "Deleting..." : `Delete ${selected.size}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showModal} onOpenChange={(o) => { if (!o) { setShowModal(false); setEditParent(null); } }}>
        <DialogContent className="max-w-md mx-4">
          <DialogHeader>
            <DialogTitle>{editParent ? "Edit Parent" : "Add Parent"}</DialogTitle>
          </DialogHeader>
          <ParentForm
            parent={editParent ?? undefined}
            onSubmit={handleSubmit}
            onClose={() => { setShowModal(false); setEditParent(null); }}
            loading={saving}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
