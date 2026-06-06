import { useState } from "react";
import { IndianRupee, TrendingUp, AlertCircle, Percent, Plus, MessageCircle, Search, CheckSquare, Download } from "lucide-react";
import { useFees } from "@/hooks/useFees";
import { useBatches } from "@/hooks/useBatches";
import { formatINR, currentMonthStart, whatsappLink } from "@/lib/utils";
import { exportToExcel } from "@/lib/exportExcel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import type { Fee } from "@/hooks/useFees";

const ITEMS_PER_PAGE = 10;
type Filter = "month" | "all" | "overdue";

function MarkPaidModal({ fee, onSubmit, onClose }: { fee: Fee; onSubmit: (a: number, m: string, d: string, n: string) => void; onClose: () => void }) {
  const maxAmount = fee.amount_due - fee.amount_paid;
  const [amount, setAmount] = useState(String(maxAmount));
  const [mode, setMode] = useState("cash");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [notes, setNotes] = useState("");
  return (
    <div className="space-y-4">
      <div className="p-3 rounded-lg bg-muted/50 border border-border text-sm">
        <p className="font-medium">{(fee.students as { name: string } | null)?.name ?? "—"}</p>
        <p className="text-muted-foreground">Month: {new Date(fee.month + "T00:00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</p>
        <p className="text-muted-foreground">Amount Due: {formatINR(fee.amount_due)}</p>
        {fee.amount_paid > 0 && <p className="text-muted-foreground">Already Paid: {formatINR(fee.amount_paid)}</p>}
      </div>
      <div className="space-y-1.5">
        <Label>Amount Paying (₹)</Label>
        <Input
          inputMode="numeric"
          placeholder={String(maxAmount)}
          value={amount}
          onChange={(e) => {
            const v = e.target.value.replace(/[^0-9]/g, "");
            setAmount(v);
          }}
          className="[appearance:textfield]"
        />
        {Number(amount) > maxAmount && (
          <p className="text-xs text-amber-600">Maximum payable: {formatINR(maxAmount)}</p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Payment Mode</Label>
          <Select value={mode} onValueChange={setMode}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="cash">Cash</SelectItem>
              <SelectItem value="upi">UPI</SelectItem>
              <SelectItem value="bank">Bank Transfer</SelectItem>
              <SelectItem value="other">Other</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Payment Date</Label>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Notes / UPI Reference</Label>
        <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={() => onSubmit(Math.min(Number(amount) || 0, maxAmount), mode, date, notes)}>Confirm Payment</Button>
      </DialogFooter>
    </div>
  );
}

function BulkMarkPaidModal({
  count,
  total,
  onSubmit,
  onClose,
  saving,
}: {
  count: number;
  total: number;
  onSubmit: (m: string, d: string, n: string) => void;
  onClose: () => void;
  saving: boolean;
}) {
  const [mode, setMode] = useState("cash");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [notes, setNotes] = useState("");
  return (
    <div className="space-y-4">
      <div className="p-3 rounded-lg bg-muted/50 border border-border text-sm space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground">Students</span>
          <span className="font-semibold text-foreground">{count}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground">Total amount</span>
          <span className="font-bold text-foreground">{formatINR(total)}</span>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Each selected student will be marked as <strong>fully paid</strong> their outstanding balance. For partial payments, use individual "Mark Paid" buttons.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Payment Mode</Label>
          <Select value={mode} onValueChange={setMode}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="cash">Cash</SelectItem>
              <SelectItem value="upi">UPI</SelectItem>
              <SelectItem value="bank">Bank Transfer</SelectItem>
              <SelectItem value="other">Other</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Payment Date</Label>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Notes / UPI Reference</Label>
        <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional (applied to all)" />
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
        <Button onClick={() => onSubmit(mode, date, notes)} disabled={saving}>
          {saving ? "Saving..." : `Confirm ${count} Payment${count !== 1 ? "s" : ""}`}
        </Button>
      </DialogFooter>
    </div>
  );
}

function GenerateModal({ onSubmit, onClose, loading }: { onSubmit: (m: string) => void; onClose: () => void; loading?: boolean }) {
  const [month, setMonth] = useState(currentMonthStart().slice(0, 7));
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Creates fee records for all active students based on their batch monthly fee. Records that already exist will be skipped.
      </p>
      <div className="space-y-1.5">
        <Label>Month</Label>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="w-full h-9 px-3 text-sm rounded-md border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={() => onSubmit(`${month}-01`)} disabled={loading}>
          {loading ? "Generating..." : "Generate"}
        </Button>
      </DialogFooter>
    </div>
  );
}

function FeeCard({ f, status, onMarkPaid, onReminder, selectable, checked, onToggle }: {
  f: Fee;
  status: { label: string; cls: string };
  onMarkPaid: () => void;
  onReminder: () => void;
  selectable: boolean;
  checked: boolean;
  onToggle: () => void;
}) {
  const studentName = (f.students as { name: string } | null)?.name ?? "—";
  const batchName = (f.students as { batches?: { name: string } | null } | null)?.batches?.name ?? "—";
  const balance = Math.max(0, f.amount_due - f.amount_paid);
  return (
    <div className={`p-4 border-b border-border last:border-0 transition-colors ${checked ? "bg-primary/5" : ""}`}>
      <div className="flex items-start gap-3">
        {selectable && (
          <Checkbox
            checked={checked}
            onCheckedChange={onToggle}
            className="mt-0.5 flex-shrink-0"
          />
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-foreground text-sm">{studentName}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{batchName} · {new Date(f.month + "T00:00:00").toLocaleDateString("en-IN", { month: "short", year: "numeric" })}</p>
            </div>
            <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex-shrink-0 ${status.cls}`}>{status.label}</span>
          </div>
          <div className="flex items-center justify-between mt-3 gap-2">
            <div className="flex gap-3 text-sm">
              <span className="text-muted-foreground text-xs">Due: <span className="font-medium text-foreground">{formatINR(f.amount_due)}</span></span>
              <span className="text-muted-foreground text-xs">Paid: <span className="font-medium text-green-700">{formatINR(f.amount_paid)}</span></span>
              {balance > 0 && <span className="text-muted-foreground text-xs">Bal: <span className="font-medium text-red-600">{formatINR(balance)}</span></span>}
            </div>
            <div className="flex gap-1.5 flex-shrink-0">
              {status.label !== "Paid" && (
                <button
                  onClick={onReminder}
                  className="p-1.5 rounded-md text-green-600 hover:bg-green-50 border border-green-200 transition-colors"
                  title="Send WhatsApp reminder"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                </button>
              )}
              {f.amount_paid < f.amount_due && (
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={onMarkPaid}>Mark Paid</Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Fees() {
  const [filter, setFilter] = useState<Filter>("month");
  const [search, setSearch] = useState("");
  const [batchFilter, setBatchFilter] = useState("all");
  const { fees, loading, stats, markPaid, bulkMarkPaid, generateFees } = useFees(filter);
  const { batches } = useBatches();
  const [markPaidFee, setMarkPaidFee] = useState<Fee | null>(null);
  const [showGenerate, setShowGenerate] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showBulk, setShowBulk] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);

  const filtered = fees.filter((f) => {
    const name = (f.students as { name: string } | null)?.name?.toLowerCase() ?? "";
    if (search && !name.includes(search.toLowerCase())) return false;
    if (batchFilter !== "all") {
      const bid = (f.students as { batch_id?: string | null } | null)?.batch_id;
      if (bid !== batchFilter) return false;
    }
    return true;
  });

  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
  const paginated = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  // Only unpaid fees are selectable
  const selectableOnPage = paginated.filter((f) => f.amount_paid < f.amount_due).map((f) => f.id);
  const allPageSelected = selectableOnPage.length > 0 && selectableOnPage.every((id) => selected.has(id));
  const somePageSelected = selectableOnPage.some((id) => selected.has(id));

  const toggleAll = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        selectableOnPage.forEach((id) => next.delete(id));
      } else {
        selectableOnPage.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const toggleOne = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const clearSelection = () => setSelected(new Set());

  // Selected fees (must still be unpaid in current view)
  const selectedFees = fees.filter((f) => selected.has(f.id) && f.amount_paid < f.amount_due);
  const selectedTotal = selectedFees.reduce((s, f) => s + (f.amount_due - f.amount_paid), 0);

  const handleMarkPaid = async (amount: number, mode: string, date: string, notes: string) => {
    if (!markPaidFee) return;
    await markPaid(markPaidFee.id, amount, mode, date, notes || undefined);
    setMarkPaidFee(null);
  };

  const handleBulkMarkPaid = async (mode: string, date: string, notes: string) => {
    setBulkSaving(true);
    const ids = selectedFees.map((f) => f.id);
    const ok = await bulkMarkPaid(ids, mode, date, notes || undefined);
    setBulkSaving(false);
    if (ok) {
      setShowBulk(false);
      clearSelection();
    }
  };

  const handleGenerate = async (month: string) => {
    setGenerating(true);
    await generateFees(month);
    setGenerating(false);
    setShowGenerate(false);
  };

  const exportFees = () => {
    const data = filtered.map((f) => {
      const studentName = (f.students as { name: string } | null)?.name ?? "";
      const batchName = (f.students as { batches?: { name: string } | null } | null)?.batches?.name ?? "";
      const balance = Math.max(0, f.amount_due - f.amount_paid);
      const isPaid = f.amount_paid >= f.amount_due;
      const isOverdue = !isPaid && f.month < currentMonthStart();
      return {
        "Student": studentName,
        "Batch": batchName,
        "Month": new Date(f.month + "T00:00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" }),
        "Amount Due (₹)": f.amount_due,
        "Amount Paid (₹)": f.amount_paid,
        "Balance (₹)": balance,
        "Status": isPaid ? "Paid" : isOverdue ? "Overdue" : "Pending",
        "Payment Mode": f.payment_mode ?? "",
        "Notes": f.notes ?? "",
      };
    });
    exportToExcel(data, `fees_${new Date().toISOString().split("T")[0]}`, "Fees");
  };

  const getFeeStatus = (f: Fee) => {
    if (f.amount_paid >= f.amount_due) return { label: "Paid", cls: "bg-green-100 text-green-700" };
    if (f.month < currentMonthStart()) return { label: "Overdue", cls: "bg-red-100 text-red-700" };
    return { label: "Pending", cls: "bg-amber-100 text-amber-700" };
  };

  const handleReminder = (f: Fee) => {
    const name = (f.students as { name: string } | null)?.name ?? "Student";
    const month = new Date(f.month + "T00:00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    const balance = formatINR(Math.max(0, f.amount_due - f.amount_paid));
    const msg = `Hi, this is a reminder that the fee of ${balance} for ${month} is pending for ${name}. Please make the payment at your earliest. - coachOS`;
    const parentPhone = (f.students as { parents?: { phone: string } | null } | null)?.parents?.phone;
    const url = parentPhone ? whatsappLink(parentPhone, msg) : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank");
  };

  const statCards = [
    { label: "Collected", value: formatINR(stats.collected), icon: TrendingUp, color: "text-green-600", bg: "bg-green-50" },
    { label: "Pending", value: formatINR(stats.pending), icon: IndianRupee, color: "text-amber-600", bg: "bg-amber-50" },
    { label: "Overdue", value: formatINR(stats.totalOverdue), icon: AlertCircle, color: "text-red-600", bg: "bg-red-50" },
    { label: "Rate", value: `${stats.collectionRate}%`, icon: Percent, color: "text-blue-600", bg: "bg-blue-50" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight">Fees</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Track collections and outstanding dues</p>
        </div>
        <div className="flex items-center gap-2">
          {filtered.length > 0 && (
            <Button variant="outline" size="sm" onClick={exportFees} className="flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" /> Export
            </Button>
          )}
          <Button onClick={() => setShowGenerate(true)}>
            <Plus className="w-4 h-4 mr-1.5" /> Generate Fees
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {statCards.map((c) => (
          <div key={c.label} className="bg-card border border-card-border rounded-xl p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">{c.label}</p>
                <p className="text-lg sm:text-xl font-bold text-foreground mt-1 truncate">{c.value}</p>
              </div>
              <div className={`w-8 h-8 rounded-lg ${c.bg} flex items-center justify-center flex-shrink-0`}>
                <c.icon className={`w-4 h-4 ${c.color}`} />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Filters row */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="flex gap-1 p-1 bg-muted rounded-lg w-fit">
          {(["month", "all", "overdue"] as Filter[]).map((f) => (
            <button
              key={f}
              onClick={() => { setFilter(f); setPage(1); clearSelection(); }}
              className={`px-3 sm:px-4 py-1.5 text-sm font-medium rounded-md transition-all ${filter === f ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {f === "month" ? "This Month" : f === "all" ? "All Time" : "Overdue"}
            </button>
          ))}
        </div>
        <div className="flex gap-2 flex-1">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input
              placeholder="Search student..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="pl-8 h-9 text-sm"
            />
          </div>
          <Select value={batchFilter} onValueChange={(v) => { setBatchFilter(v); setPage(1); }}>
            <SelectTrigger className="w-36 h-9">
              <SelectValue placeholder="All batches" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All batches</SelectItem>
              {batches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Bulk action bar */}
      {selected.size > 0 && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-primary/30 bg-primary/5">
          <div className="flex items-center gap-2 min-w-0">
            <CheckSquare className="w-4 h-4 text-primary flex-shrink-0" />
            <span className="text-sm font-medium text-foreground">
              {selectedFees.length} selected
            </span>
            <span className="text-sm text-muted-foreground hidden sm:inline">
              · Total: <span className="font-semibold text-foreground">{formatINR(selectedTotal)}</span>
            </span>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={clearSelection}>
              Clear
            </Button>
            <Button size="sm" className="h-7 text-xs" onClick={() => setShowBulk(true)}>
              Mark All Paid
            </Button>
          </div>
        </div>
      )}

      {/* Table — desktop | Cards — mobile */}
      <div className="rounded-xl border border-card-border bg-card shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-4 space-y-3">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
          </div>
        ) : paginated.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-muted-foreground gap-3">
            <IndianRupee className="w-10 h-10 opacity-20" />
            <p className="font-medium">No fee records found</p>
            <Button variant="outline" size="sm" onClick={() => setShowGenerate(true)}>Generate Fees</Button>
          </div>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="sm:hidden divide-y divide-border">
              {paginated.map((f) => (
                <FeeCard
                  key={f.id}
                  f={f}
                  status={getFeeStatus(f)}
                  onMarkPaid={() => setMarkPaidFee(f)}
                  onReminder={() => handleReminder(f)}
                  selectable={f.amount_paid < f.amount_due}
                  checked={selected.has(f.id)}
                  onToggle={() => toggleOne(f.id)}
                />
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm min-w-[520px]">
                <thead>
                  <tr className="border-b border-border bg-muted/30">
                    <th className="px-4 py-3 w-10">
                      <Checkbox
                        checked={allPageSelected}
                        data-state={somePageSelected && !allPageSelected ? "indeterminate" : undefined}
                        onCheckedChange={toggleAll}
                        disabled={selectableOnPage.length === 0}
                        aria-label="Select all unpaid"
                      />
                    </th>
                    <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Student</th>
                    <th className="text-left px-4 py-3 font-semibold text-muted-foreground hidden md:table-cell">Batch</th>
                    <th className="text-left px-4 py-3 font-semibold text-muted-foreground hidden sm:table-cell">Month</th>
                    <th className="text-right px-4 py-3 font-semibold text-muted-foreground">Due</th>
                    <th className="text-right px-4 py-3 font-semibold text-muted-foreground">Paid</th>
                    <th className="text-right px-4 py-3 font-semibold text-muted-foreground hidden lg:table-cell">Balance</th>
                    <th className="text-left px-4 py-3 font-semibold text-muted-foreground hidden lg:table-cell">Mode</th>
                    <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Status</th>
                    <th className="text-right px-4 py-3 font-semibold text-muted-foreground">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paginated.map((f) => {
                    const status = getFeeStatus(f);
                    const unpaid = f.amount_paid < f.amount_due;
                    const isChecked = selected.has(f.id);
                    return (
                      <tr key={f.id} className={`hover:bg-muted/20 transition-colors ${isChecked ? "bg-primary/5" : ""}`}>
                        <td className="px-4 py-3">
                          {unpaid ? (
                            <Checkbox
                              checked={isChecked}
                              onCheckedChange={() => toggleOne(f.id)}
                              aria-label={`Select ${(f.students as { name: string } | null)?.name ?? f.id}`}
                            />
                          ) : (
                            <span className="w-4 h-4 block" />
                          )}
                        </td>
                        <td className="px-4 py-3 font-medium text-foreground">
                          {(f.students as { name: string } | null)?.name ?? "—"}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground text-xs hidden md:table-cell">
                          {(f.students as { batches?: { name: string } | null } | null)?.batches?.name ?? "—"}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground text-xs hidden sm:table-cell">
                          {new Date(f.month + "T00:00:00").toLocaleDateString("en-IN", { month: "short", year: "numeric" })}
                        </td>
                        <td className="px-4 py-3 text-right font-medium">{formatINR(f.amount_due)}</td>
                        <td className="px-4 py-3 text-right text-green-700 font-medium">{formatINR(f.amount_paid)}</td>
                        <td className="px-4 py-3 text-right hidden lg:table-cell">
                          <span className={f.amount_due - f.amount_paid > 0 ? "text-red-600 font-medium" : "text-muted-foreground"}>
                            {formatINR(Math.max(0, f.amount_due - f.amount_paid))}
                          </span>
                        </td>
                        <td className="px-4 py-3 hidden lg:table-cell">
                          {f.payment_mode ? <Badge variant="outline" className="text-xs capitalize">{f.payment_mode}</Badge> : <span className="text-muted-foreground">—</span>}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${status.cls}`}>{status.label}</span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {status.label !== "Paid" && (
                              <button
                                onClick={() => handleReminder(f)}
                                className="p-1.5 rounded-md text-green-600 hover:bg-green-50 border border-green-200 transition-colors"
                                title="Send WhatsApp reminder"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {unpaid && (
                              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setMarkPaidFee(f)}>
                                Mark Paid
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-muted/20">
            <p className="text-xs text-muted-foreground">Page {page} of {totalPages} · {filtered.length} records</p>
            <div className="flex gap-1">
              <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)} className="h-7 text-xs">Prev</Button>
              <Button size="sm" variant="outline" disabled={page === totalPages} onClick={() => setPage(page + 1)} className="h-7 text-xs">Next</Button>
            </div>
          </div>
        )}
      </div>

      {/* Single mark paid dialog */}
      <Dialog open={!!markPaidFee} onOpenChange={(o) => !o && setMarkPaidFee(null)}>
        <DialogContent className="max-w-md mx-4">
          <DialogHeader><DialogTitle>Mark as Paid</DialogTitle></DialogHeader>
          {markPaidFee && <MarkPaidModal fee={markPaidFee} onSubmit={handleMarkPaid} onClose={() => setMarkPaidFee(null)} />}
        </DialogContent>
      </Dialog>

      {/* Bulk mark paid dialog */}
      <Dialog open={showBulk} onOpenChange={(o) => !o && !bulkSaving && setShowBulk(false)}>
        <DialogContent className="max-w-md mx-4">
          <DialogHeader><DialogTitle>Bulk Mark as Paid</DialogTitle></DialogHeader>
          <BulkMarkPaidModal
            count={selectedFees.length}
            total={selectedTotal}
            onSubmit={handleBulkMarkPaid}
            onClose={() => setShowBulk(false)}
            saving={bulkSaving}
          />
        </DialogContent>
      </Dialog>

      {/* Generate fees dialog */}
      <Dialog open={showGenerate} onOpenChange={(o) => !o && setShowGenerate(false)}>
        <DialogContent className="max-w-md mx-4">
          <DialogHeader><DialogTitle>Generate Fees for Month</DialogTitle></DialogHeader>
          <GenerateModal onSubmit={handleGenerate} onClose={() => setShowGenerate(false)} loading={generating} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
