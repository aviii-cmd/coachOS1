import { useState, useEffect, useMemo } from "react";
import { Users, Search, Plus, ChevronRight, Phone, Mail, Calendar, MessageCircle, CheckSquare, Square, LayersIcon, Loader2, UserPlus, Trash2, Download } from "lucide-react";
import { useStudents, type StudentInput } from "@/hooks/useStudents";
import { useBatches } from "@/hooks/useBatches";
import { useParents } from "@/hooks/useParents";
import { supabase } from "@/lib/supabase";
import { formatDate, formatINR, currentMonthStart, whatsappLink } from "@/lib/utils";
import { exportToExcel } from "@/lib/exportExcel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import type { Student } from "@/hooks/useStudents";

const ITEMS_PER_PAGE = 10;

interface StudentFormProps {
  student?: Student;
  batches: { id: string; name: string }[];
  parents: { id: string; name: string }[];
  onSubmit: (data: StudentInput) => void;
  onClose: () => void;
  onQuickAddParent: (name: string, phone: string) => Promise<{ id: string } | null>;
  loading?: boolean;
}

function StudentForm({ student, batches, parents: initialParents, onSubmit, onClose, onQuickAddParent, loading }: StudentFormProps) {
  const [form, setForm] = useState<StudentInput>({
    name: student?.name ?? "",
    phone: student?.phone ?? "",
    email: student?.email ?? "",
    batch_id: student?.batch_id ?? null,
    parent_id: student?.parent_id ?? null,
    fee_plan: student?.fee_plan ?? "monthly",
    enrolled_at: student?.enrolled_at ?? new Date().toISOString().split("T")[0],
    is_active: student?.is_active ?? true,
  });
  const [parents, setParents] = useState(initialParents);
  const [showQuickParent, setShowQuickParent] = useState(false);
  const [quickName, setQuickName] = useState("");
  const [quickPhone, setQuickPhone] = useState("");
  const [quickSaving, setQuickSaving] = useState(false);

  useEffect(() => { setParents(initialParents); }, [initialParents]);

  const set = (key: keyof StudentInput, val: unknown) =>
    setForm((prev) => ({ ...prev, [key]: val }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    if (form.phone && !/^\d{10}$/.test(form.phone)) {
      toast.error("Phone must be exactly 10 digits");
      return;
    }
    onSubmit(form);
  };

  const handleQuickAddParent = async () => {
    if (!quickName.trim()) { toast.error("Parent name is required"); return; }
    if (quickPhone && !/^\d{10}$/.test(quickPhone)) { toast.error("Phone must be 10 digits"); return; }
    setQuickSaving(true);
    const result = await onQuickAddParent(quickName.trim(), quickPhone);
    setQuickSaving(false);
    if (result) {
      setParents((prev) => [...prev, { id: result.id, name: quickName.trim() }]);
      set("parent_id", result.id);
      setShowQuickParent(false);
      setQuickName("");
      setQuickPhone("");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2 space-y-1.5">
          <Label>Full Name *</Label>
          <Input value={form.name} onChange={(e) => set("name", e.target.value)} required data-testid="input-student-name" />
        </div>
        <div className="space-y-1.5">
          <Label>Phone (10 digits)</Label>
          <Input value={form.phone ?? ""} onChange={(e) => set("phone", e.target.value.replace(/\D/g, "").slice(0, 10))} maxLength={10} data-testid="input-student-phone" />
        </div>
        <div className="space-y-1.5">
          <Label>Email</Label>
          <Input type="email" value={form.email ?? ""} onChange={(e) => set("email", e.target.value)} data-testid="input-student-email" />
        </div>
        <div className="space-y-1.5">
          <Label>Batch</Label>
          <Select value={form.batch_id ?? "__none"} onValueChange={(v) => set("batch_id", v === "__none" ? null : v)}>
            <SelectTrigger data-testid="select-student-batch"><SelectValue placeholder="Select batch" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">No batch</SelectItem>
              {batches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label>Parent</Label>
            <button
              type="button"
              onClick={() => setShowQuickParent((v) => !v)}
              className="flex items-center gap-1 text-xs text-primary hover:underline"
            >
              <UserPlus className="w-3 h-3" />
              {showQuickParent ? "Cancel" : "Add new"}
            </button>
          </div>
          {showQuickParent ? (
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 space-y-2">
              <Input
                placeholder="Parent name *"
                value={quickName}
                onChange={(e) => setQuickName(e.target.value)}
                className="h-8 text-sm"
              />
              <div className="flex gap-2">
                <Input
                  placeholder="Phone (10 digits)"
                  value={quickPhone}
                  onChange={(e) => setQuickPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  maxLength={10}
                  className="h-8 text-sm flex-1"
                />
                <Button type="button" size="sm" className="h-8 text-xs px-3" disabled={quickSaving || !quickName.trim()} onClick={handleQuickAddParent}>
                  {quickSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Add"}
                </Button>
              </div>
            </div>
          ) : (
            <Select value={form.parent_id ?? "__none"} onValueChange={(v) => set("parent_id", v === "__none" ? null : v)}>
              <SelectTrigger data-testid="select-student-parent"><SelectValue placeholder="Select parent" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">No parent</SelectItem>
                {parents.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
        </div>
        <div className="space-y-1.5">
          <Label>Fee Plan</Label>
          <Select value={form.fee_plan ?? "monthly"} onValueChange={(v) => set("fee_plan", v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="monthly">Monthly</SelectItem>
              <SelectItem value="quarterly">Quarterly</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Enrolled Date</Label>
          <Input type="date" value={form.enrolled_at ?? ""} onChange={(e) => set("enrolled_at", e.target.value)} />
        </div>
      </div>
      <DialogFooter className="mt-2">
        <Button variant="outline" type="button" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={loading} data-testid="button-student-save">
          {loading ? "Saving..." : student ? "Update" : "Add Student"}
        </Button>
      </DialogFooter>
    </form>
  );
}

interface MonthAtt { present: number; absent: number; late: number; total: number }
interface FeeRecord { id: string; month: string; amount_due: number; amount_paid: number }

function StudentDrawer({ student, onClose }: { student: Student; onClose: () => void }) {
  const [monthAtt, setMonthAtt] = useState<MonthAtt>({ present: 0, absent: 0, late: 0, total: 0 });
  const [todayStatus, setTodayStatus] = useState<string | null>(null);
  const [feeHistory, setFeeHistory] = useState<FeeRecord[]>([]);
  const [drawerLoading, setDrawerLoading] = useState(true);

  useEffect(() => {
    const monthStart = currentMonthStart();
    const today = new Date().toISOString().split("T")[0];
    setDrawerLoading(true);
    Promise.all([
      supabase.from("attendance").select("status, date").eq("student_id", student.id).gte("date", monthStart),
      supabase.from("fees").select("id, month, amount_due, amount_paid").eq("student_id", student.id).order("month", { ascending: false }).limit(6),
    ]).then(([attResult, feeResult]) => {
      const attData = attResult.data ?? [];
      setMonthAtt({
        present: attData.filter((r) => r.status === "present").length,
        absent: attData.filter((r) => r.status === "absent").length,
        late: attData.filter((r) => r.status === "late").length,
        total: attData.length,
      });
      const todayRecord = attData.find((r) => r.date === today);
      setTodayStatus(todayRecord?.status ?? null);
      setFeeHistory(feeResult.data ?? []);
      setDrawerLoading(false);
    });
  }, [student.id]);

  const parentPhone = (student.parents as { name: string; phone: string } | null)?.phone;
  const parentName = (student.parents as { name: string; phone: string } | null)?.name;

  const sendWhatsApp = () => {
    if (!parentPhone) return;
    const msg = `Hello ${parentName ?? "Parent"}, this is a message regarding ${student.name} from coachOS.`;
    window.open(whatsappLink(parentPhone, msg), "_blank");
  };

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader className="pr-6">
          <SheetTitle>{student.name}</SheetTitle>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            <Badge variant={student.is_active ? "default" : "outline"} className="text-xs">
              {student.is_active ? "Active" : "Inactive"}
            </Badge>
            <Badge variant="outline" className="text-xs capitalize">{student.fee_plan}</Badge>
            {(student.batches as { name: string } | null)?.name && (
              <Badge variant="outline" className="text-xs">
                {(student.batches as { name: string }).name}
              </Badge>
            )}
          </div>
        </SheetHeader>

        {drawerLoading ? (
          <div className="mt-6 space-y-4">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Contact</h3>
              <div className="space-y-1.5">
                {student.phone && (
                  <div className="flex items-center gap-2 text-sm">
                    <Phone className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                    <span>{student.phone}</span>
                  </div>
                )}
                {student.email && (
                  <div className="flex items-center gap-2 text-sm">
                    <Mail className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                    <span className="break-all">{student.email}</span>
                  </div>
                )}
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                  <span>Enrolled {formatDate(student.enrolled_at)}</span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                This Month's Attendance
                {todayStatus && (
                  <span className={`ml-2 font-medium normal-case capitalize ${todayStatus === "present" ? "text-green-600" : todayStatus === "absent" ? "text-red-600" : "text-amber-600"}`}>
                    · Today: {todayStatus}
                  </span>
                )}
              </h3>
              <div className="grid grid-cols-3 gap-2">
                <div className="text-center py-2.5 rounded-lg bg-green-50 border border-green-100">
                  <p className="text-xl font-bold text-green-700">{monthAtt.present}</p>
                  <p className="text-xs text-green-600">Present</p>
                </div>
                <div className="text-center py-2.5 rounded-lg bg-red-50 border border-red-100">
                  <p className="text-xl font-bold text-red-700">{monthAtt.absent}</p>
                  <p className="text-xs text-red-600">Absent</p>
                </div>
                <div className="text-center py-2.5 rounded-lg bg-amber-50 border border-amber-100">
                  <p className="text-xl font-bold text-amber-700">{monthAtt.late}</p>
                  <p className="text-xs text-amber-600">Late</p>
                </div>
              </div>
              {monthAtt.total > 0 && (
                <p className="text-xs text-muted-foreground text-right">
                  {Math.round((monthAtt.present / monthAtt.total) * 100)}% attendance ({monthAtt.total} days recorded)
                </p>
              )}
            </div>

            {student.parents && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Parent</h3>
                <div className="p-3 rounded-lg bg-muted/50 border border-border space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{parentName}</p>
                      <p className="text-xs text-muted-foreground">{parentPhone}</p>
                    </div>
                    {parentPhone && (
                      <button
                        onClick={sendWhatsApp}
                        className="flex items-center gap-1.5 text-xs px-3 py-1.5 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors flex-shrink-0"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Last 6 Months — Fee History</h3>
              {feeHistory.length === 0 ? (
                <p className="text-sm text-muted-foreground">No fee records found</p>
              ) : (
                <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
                  {feeHistory.map((f) => {
                    const isPaid = f.amount_paid >= f.amount_due;
                    const balance = Math.max(0, f.amount_due - f.amount_paid);
                    return (
                      <div key={f.id} className="flex items-center justify-between px-3 py-2.5 text-sm bg-card">
                        <span className="text-muted-foreground">
                          {new Date(f.month + "T00:00:00").toLocaleDateString("en-IN", { month: "short", year: "numeric" })}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{formatINR(f.amount_paid)}</span>
                          {!isPaid && <span className="text-xs text-red-500">({formatINR(balance)} due)</span>}
                          <Badge variant={isPaid ? "default" : "destructive"} className="text-xs">
                            {isPaid ? "Paid" : "Due"}
                          </Badge>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

export default function Students() {
  const { students, loading, createStudent, updateStudent, deleteStudent, refetch } = useStudents();
  const { batches } = useBatches();
  const { parents, createParent } = useParents();

  const [search, setSearch] = useState("");
  const [batchFilter, setBatchFilter] = useState("");
  const [activeOnly, setActiveOnly] = useState(true);
  const [page, setPage] = useState(1);
  const [showModal, setShowModal] = useState(false);
  const [editStudent, setEditStudent] = useState<Student | null>(null);
  const [drawerStudent, setDrawerStudent] = useState<Student | null>(null);
  const [saving, setSaving] = useState(false);

  // Bulk selection
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showBulkAssign, setShowBulkAssign] = useState(false);
  const [bulkBatch, setBulkBatch] = useState("__none");
  const [bulkAssigning, setBulkAssigning] = useState(false);
  const [showBulkDelete, setShowBulkDelete] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const filtered = useMemo(() => {
    let list = students;
    if (activeOnly) list = list.filter((s) => s.is_active);
    if (batchFilter === "__unassigned") list = list.filter((s) => !s.batch_id);
    else if (batchFilter) list = list.filter((s) => s.batch_id === batchFilter);
    if (search) {
      const q = search.toLowerCase();
      list = list.filter((s) => s.name.toLowerCase().includes(q) || (s.phone ?? "").includes(q));
    }
    return list;
  }, [students, activeOnly, batchFilter, search]);

  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
  const paginated = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const allPageSelected = paginated.length > 0 && paginated.every((s) => selected.has(s.id));
  const somePageSelected = paginated.some((s) => selected.has(s.id));

  const toggleAll = () => {
    if (allPageSelected) {
      setSelected((prev) => {
        const next = new Set(prev);
        paginated.forEach((s) => next.delete(s.id));
        return next;
      });
    } else {
      setSelected((prev) => {
        const next = new Set(prev);
        paginated.forEach((s) => next.add(s.id));
        return next;
      });
    }
  };

  const toggleOne = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const handleBulkAssign = async () => {
    if (bulkBatch === "__none") { toast.error("Please select a batch"); return; }
    setBulkAssigning(true);
    const ids = Array.from(selected);
    const { error } = await supabase
      .from("students")
      .update({ batch_id: bulkBatch })
      .in("id", ids);
    setBulkAssigning(false);
    if (error) { toast.error(error.message); return; }
    const batchName = batches.find((b) => b.id === bulkBatch)?.name ?? "batch";
    toast.success(`${ids.length} student${ids.length !== 1 ? "s" : ""} assigned to ${batchName}`);
    setSelected(new Set());
    setShowBulkAssign(false);
    setBulkBatch("__none");
    await refetch();
  };

  const handleBulkDelete = async () => {
    setBulkDeleting(true);
    const ids = Array.from(selected);
    const { error } = await supabase.from("students").delete().in("id", ids);
    setBulkDeleting(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`${ids.length} student${ids.length !== 1 ? "s" : ""} deleted`);
    setSelected(new Set());
    setShowBulkDelete(false);
    await refetch();
  };

  const handleSubmit = async (data: StudentInput) => {
    setSaving(true);
    const resolved = { ...data };
    if (!resolved.phone && resolved.parent_id) {
      const parent = parents.find((p) => p.id === resolved.parent_id);
      if (parent?.phone && parent.phone !== "0000000000") resolved.phone = parent.phone;
    }
    if (editStudent) await updateStudent(editStudent.id, resolved);
    else await createStudent(resolved);
    setSaving(false);
    setShowModal(false);
    setEditStudent(null);
  };

  const exportStudents = () => {
    const data = filtered.map((s) => ({
      "Name": s.name,
      "Phone": s.phone ?? "",
      "Email": s.email ?? "",
      "Batch": (s.batches as { name: string } | null)?.name ?? "No batch",
      "Fee Plan": s.fee_plan ?? "monthly",
      "Enrolled Date": s.enrolled_at ?? "",
      "Status": s.is_active ? "Active" : "Inactive",
    }));
    exportToExcel(data, "students", "Students");
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight">Students</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{filtered.length} student{filtered.length !== 1 ? "s" : ""}</p>
        </div>
        <div className="flex items-center gap-2">
          {filtered.length > 0 && (
            <Button variant="outline" size="sm" onClick={exportStudents} className="flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" /> Export
            </Button>
          )}
          <Button onClick={() => { setEditStudent(null); setShowModal(true); }} data-testid="button-add-student">
            <Plus className="w-4 h-4 mr-1.5" /> Add Student
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search by name or phone..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="pl-9"
            data-testid="input-search-students"
          />
        </div>
        <div className="flex gap-2">
          <Select value={batchFilter || "all"} onValueChange={(v) => { setBatchFilter(v === "all" ? "" : v); setPage(1); }}>
            <SelectTrigger className="w-full sm:w-44">
              <SelectValue placeholder="All batches" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All batches</SelectItem>
              <SelectItem value="__unassigned">No batch assigned</SelectItem>
              {batches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="flex rounded-lg border border-border overflow-hidden flex-shrink-0">
            <button
              onClick={() => { setActiveOnly(true); setPage(1); }}
              className={`px-3 py-1.5 text-sm font-medium transition-colors ${activeOnly ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-muted"}`}
            >Active</button>
            <button
              onClick={() => { setActiveOnly(false); setPage(1); }}
              className={`px-3 py-1.5 text-sm font-medium transition-colors ${!activeOnly ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-muted"}`}
            >All</button>
          </div>
        </div>
      </div>

      {/* Bulk action bar */}
      {selected.size > 0 && (
        <div className="flex items-center gap-3 px-4 py-2.5 rounded-lg bg-primary/5 border border-primary/20">
          <span className="text-sm font-medium text-primary">{selected.size} selected</span>
          <div className="flex-1" />
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs border-primary/30 text-primary hover:bg-primary/10"
            onClick={() => setShowBulkAssign(true)}
          >
            <LayersIcon className="w-3.5 h-3.5 mr-1.5" />
            Assign Batch
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs border-destructive/30 text-destructive hover:bg-destructive/5"
            onClick={() => setShowBulkDelete(true)}
          >
            <Trash2 className="w-3.5 h-3.5 mr-1.5" />
            Delete
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs text-muted-foreground"
            onClick={() => setSelected(new Set())}
          >
            Clear
          </Button>
        </div>
      )}

      {/* Table */}
      <div className="rounded-xl border border-card-border bg-card shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-4 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
          </div>
        ) : paginated.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-muted-foreground gap-3">
            <Users className="w-10 h-10 opacity-25" />
            <p className="font-medium">No students found</p>
            <Button variant="outline" size="sm" onClick={() => setShowModal(true)}>Add your first student</Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[340px]">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="px-4 py-3 w-9">
                    <button onClick={toggleAll} className="text-muted-foreground hover:text-foreground transition-colors">
                      {allPageSelected
                        ? <CheckSquare className="w-4 h-4 text-primary" />
                        : somePageSelected
                          ? <CheckSquare className="w-4 h-4 text-primary/50" />
                          : <Square className="w-4 h-4" />
                      }
                    </button>
                  </th>
                  <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Name</th>
                  <th className="text-left px-4 py-3 font-semibold text-muted-foreground hidden sm:table-cell">Phone</th>
                  <th className="text-left px-4 py-3 font-semibold text-muted-foreground hidden md:table-cell">Batch</th>
                  <th className="text-left px-4 py-3 font-semibold text-muted-foreground hidden lg:table-cell">Plan</th>
                  <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Status</th>
                  <th className="text-right px-4 py-3 font-semibold text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paginated.map((s) => (
                  <tr key={s.id} className={`hover:bg-muted/20 transition-colors ${selected.has(s.id) ? "bg-primary/5" : ""}`}>
                    <td className="px-4 py-3">
                      <button onClick={() => toggleOne(s.id)} className="text-muted-foreground hover:text-foreground transition-colors">
                        {selected.has(s.id)
                          ? <CheckSquare className="w-4 h-4 text-primary" />
                          : <Square className="w-4 h-4" />
                        }
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => setDrawerStudent(s)}
                        className="font-medium text-primary hover:underline text-left"
                      >
                        {s.name}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground hidden sm:table-cell">{s.phone ?? "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">
                      {(s.batches as { name: string } | null)?.name ?? <span className="text-muted-foreground/50 italic text-xs">No batch</span>}
                    </td>
                    <td className="px-4 py-3 hidden lg:table-cell">
                      <Badge variant="outline" className="text-xs capitalize">{s.fee_plan}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${s.is_active ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground"}`}>
                        {s.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { setEditStudent(s); setShowModal(true); }}>Edit</Button>
                        <Button size="sm" variant="ghost" className="h-7 text-xs text-destructive hover:text-destructive" onClick={() => deleteStudent(s.id)}>Delete</Button>
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setDrawerStudent(s)}>
                          <ChevronRight className="w-4 h-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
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

      {/* Bulk assign dialog */}
      <Dialog open={showBulkAssign} onOpenChange={(o) => !o && setShowBulkAssign(false)}>
        <DialogContent className="max-w-sm mx-4">
          <DialogHeader>
            <DialogTitle>Assign Batch to {selected.size} Student{selected.size !== 1 ? "s" : ""}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <p className="text-sm text-muted-foreground">
              Choose the batch to assign to all {selected.size} selected student{selected.size !== 1 ? "s" : ""}. This will overwrite their current batch.
            </p>
            <Select value={bulkBatch} onValueChange={setBulkBatch}>
              <SelectTrigger>
                <SelectValue placeholder="Select a batch…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">— Select batch —</SelectItem>
                {batches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name}{b.subject ? ` · ${b.subject}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowBulkAssign(false)}>Cancel</Button>
            <Button onClick={handleBulkAssign} disabled={bulkAssigning || bulkBatch === "__none"}>
              {bulkAssigning ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Assigning...</> : "Assign Batch"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk delete confirmation */}
      <Dialog open={showBulkDelete} onOpenChange={(o) => !o && setShowBulkDelete(false)}>
        <DialogContent className="max-w-sm mx-4">
          <DialogHeader><DialogTitle>Delete {selected.size} Student{selected.size !== 1 ? "s" : ""}?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            This will permanently delete <strong>{selected.size} student{selected.size !== 1 ? "s" : ""}</strong> and all their associated attendance and fee records. This cannot be undone.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowBulkDelete(false)}>Cancel</Button>
            <Button variant="destructive" disabled={bulkDeleting} onClick={handleBulkDelete}>
              {bulkDeleting ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Deleting...</> : `Delete ${selected.size}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showModal} onOpenChange={(o) => { if (!o) { setShowModal(false); setEditStudent(null); } }}>
        <DialogContent className="max-w-lg mx-4">
          <DialogHeader>
            <DialogTitle>{editStudent ? "Edit Student" : "Add Student"}</DialogTitle>
          </DialogHeader>
          <StudentForm
            student={editStudent ?? undefined}
            batches={batches}
            parents={parents}
            onSubmit={handleSubmit}
            onClose={() => { setShowModal(false); setEditStudent(null); }}
            onQuickAddParent={async (name, phone) => {
              const result = await createParent({ name, phone });
              return result ? { id: result.id } : null;
            }}
            loading={saving}
          />
        </DialogContent>
      </Dialog>

      {drawerStudent && <StudentDrawer student={drawerStudent} onClose={() => setDrawerStudent(null)} />}
    </div>
  );
}
