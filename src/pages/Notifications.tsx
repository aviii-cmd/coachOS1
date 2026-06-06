import { useState, useEffect, useCallback } from "react";
import { Bell, MessageCircle, Mail, TrendingUp, Send, AlertCircle, CheckCircle2, Phone, Radio } from "lucide-react";
import { useNotifications } from "@/hooks/useNotifications";
import { useBatches } from "@/hooks/useBatches";
import { useInstituteContext } from "@/context/InstituteContext";
import { supabase } from "@/lib/supabase";
import { formatINR, whatsappLink, currentMonthStart } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

const ITEMS_PER_PAGE = 10;

const CHANNEL_STYLES: Record<string, string> = {
  whatsapp: "bg-green-100 text-green-700",
  email: "bg-blue-100 text-blue-700",
};

const TYPE_LABELS: Record<string, string> = {
  fee_reminder: "Fee Reminder",
  attendance_alert: "Attendance Alert",
  attendance_report: "Attendance Report",
  general: "General",
};

interface PendingFeeRow {
  feeId: string;
  studentId: string;
  studentName: string;
  parentId: string | null;
  parentName: string;
  parentPhone: string;
  month: string;
  balance: number;
  sent: boolean;
}

interface BroadcastParent {
  parentId: string;
  parentName: string;
  parentPhone: string;
  studentId: string;
  studentName: string;
  sent: boolean;
}

type BroadcastTemplate = "fee_reminder" | "holiday" | "test_result" | "custom";

const BROADCAST_TEMPLATES: { value: BroadcastTemplate; label: string; body: string }[] = [
  {
    value: "fee_reminder",
    label: "Fee Reminder",
    body: "Dear [Parent Name], this is a reminder that [Student Name]'s fees are due for this month. Please make the payment at your earliest convenience. Thank you.",
  },
  {
    value: "holiday",
    label: "Holiday Notice",
    body: "Dear [Parent Name], please note that the institute will remain closed tomorrow. Classes will resume on the next scheduled day. Apologies for any inconvenience.",
  },
  {
    value: "test_result",
    label: "Test Result",
    body: "Dear [Parent Name], [Student Name]'s test has been conducted. Please visit the institute or contact us to know the results and performance details.",
  },
  {
    value: "custom",
    label: "Custom message",
    body: "",
  },
];

function buildBroadcastMessage(template: string, parentName: string, studentName: string) {
  return template
    .replace(/\[Parent Name\]/g, parentName)
    .replace(/\[Student Name\]/g, studentName);
}

function BatchBroadcastPanel() {
  const { instituteId } = useInstituteContext();
  const { batches, loading: batchesLoading } = useBatches();
  const { logNotification } = useNotifications();

  const [selectedBatch, setSelectedBatch] = useState("");
  const [template, setTemplate] = useState<BroadcastTemplate>("fee_reminder");
  const [customMessage, setCustomMessage] = useState("");
  const [parents, setParents] = useState<BroadcastParent[]>([]);
  const [loadingParents, setLoadingParents] = useState(false);
  const [sending, setSending] = useState<Set<string>>(new Set());

  const messageBody =
    template === "custom"
      ? customMessage
      : BROADCAST_TEMPLATES.find((t) => t.value === template)?.body ?? "";

  const loadParents = useCallback(async (batchId: string) => {
    if (!instituteId || !batchId) { setParents([]); return; }
    setLoadingParents(true);
    const { data, error } = await supabase
      .from("students")
      .select("id, name, parent_id, parents(id, name, phone, whatsapp_opt_in)")
      .eq("institute_id", instituteId)
      .eq("batch_id", batchId)
      .eq("is_active", true);

    if (error) { toast.error(error.message); setLoadingParents(false); return; }

    const seen = new Set<string>();
    const rows: BroadcastParent[] = [];
    for (const s of data ?? []) {
      const p = (s.parents as unknown) as { id: string; name: string; phone: string; whatsapp_opt_in: boolean } | null;
      if (!p?.phone || p.phone === "0000000000") continue;
      if (p.whatsapp_opt_in === false) continue;
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      rows.push({
        parentId: p.id,
        parentName: p.name,
        parentPhone: p.phone,
        studentId: s.id,
        studentName: s.name,
        sent: false,
      });
    }
    setParents(rows);
    setLoadingParents(false);
  }, [instituteId]);

  useEffect(() => {
    if (selectedBatch) loadParents(selectedBatch);
    else setParents([]);
  }, [selectedBatch, loadParents]);

  const sendOne = async (row: BroadcastParent) => {
    const msg = buildBroadcastMessage(messageBody, row.parentName, row.studentName);
    if (!msg.trim()) { toast.error("Please write a message first."); return; }
    setSending((s) => new Set(s).add(row.parentId));
    window.open(whatsappLink(row.parentPhone, msg), "_blank");
    await logNotification({
      student_id: row.studentId,
      parent_id: row.parentId,
      type: template === "fee_reminder" ? "fee_reminder" : "general",
      channel: "whatsapp",
      message_body: msg,
    });
    setParents((prev) => prev.map((r) => r.parentId === row.parentId ? { ...r, sent: true } : r));
    setSending((s) => { const next = new Set(s); next.delete(row.parentId); return next; });
  };

  const sentCount = parents.filter((r) => r.sent).length;
  const unsentCount = parents.filter((r) => !r.sent).length;
  const selectedBatchName = batches.find((b) => b.id === selectedBatch)?.name ?? "";

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-card-border bg-card shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center gap-2">
          <Radio className="w-4 h-4 text-green-600" />
          <p className="text-sm font-semibold text-foreground">Batch Broadcast</p>
          <span className="text-xs text-muted-foreground">via WhatsApp</span>
        </div>

        <div className="p-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Select batch</p>
              <Select value={selectedBatch} onValueChange={setSelectedBatch}>
                <SelectTrigger>
                  <SelectValue placeholder={batchesLoading ? "Loading..." : "Choose a batch"} />
                </SelectTrigger>
                <SelectContent>
                  {batches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name} {b.student_count ? `(${b.student_count})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Message type</p>
              <Select value={template} onValueChange={(v) => setTemplate(v as BroadcastTemplate)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BROADCAST_TEMPLATES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Message preview
              {template !== "custom" && (
                <span className="ml-2 normal-case text-muted-foreground font-normal">
                  — [Parent Name] and [Student Name] will be replaced for each recipient
                </span>
              )}
            </p>
            <textarea
              className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2.5 text-sm text-foreground resize-none focus:outline-none focus:ring-1 focus:ring-primary min-h-[90px]"
              value={template === "custom" ? customMessage : messageBody}
              onChange={template === "custom" ? (e) => setCustomMessage(e.target.value) : undefined}
              readOnly={template !== "custom"}
              placeholder={template === "custom" ? "Type your message here..." : undefined}
            />
          </div>
        </div>
      </div>

      {selectedBatch && (
        <div className="rounded-xl border border-card-border bg-card shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center gap-3 flex-wrap">
            <p className="text-sm font-semibold text-foreground">
              Recipients — {selectedBatchName}
            </p>
            {sentCount > 0 && (
              <span className="text-xs bg-green-100 text-green-700 font-medium px-2 py-0.5 rounded-full">
                ✓ {sentCount} sent
              </span>
            )}
            {unsentCount > 0 && (
              <span className="text-xs text-muted-foreground ml-auto">
                {unsentCount} pending
              </span>
            )}
          </div>

          {loadingParents ? (
            <div className="p-4 space-y-2">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          ) : parents.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 gap-2 text-muted-foreground">
              <AlertCircle className="w-8 h-8 opacity-30" />
              <p className="text-sm font-medium">No parents with WhatsApp numbers found in this batch</p>
              <p className="text-xs text-center max-w-xs">
                Students need a linked parent with a valid phone number and WhatsApp opt-in enabled.
              </p>
            </div>
          ) : (
            <>
              <div className="divide-y divide-border max-h-80 overflow-y-auto">
                {parents.map((row) => (
                  <div
                    key={row.parentId}
                    className={`flex items-center gap-3 px-4 py-3 transition-colors ${row.sent ? "bg-green-50/50" : "hover:bg-muted/20"}`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground truncate">{row.studentName}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <Phone className="w-3 h-3 text-muted-foreground flex-shrink-0" />
                        <span className="text-xs text-muted-foreground">{row.parentName} · {row.parentPhone}</span>
                      </div>
                    </div>
                    {row.sent ? (
                      <div className="flex items-center gap-1 text-green-600 flex-shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                        <span className="text-xs font-medium">Sent</span>
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs flex-shrink-0 border-green-300 text-green-700 hover:bg-green-50"
                        disabled={sending.has(row.parentId) || !messageBody.trim()}
                        onClick={() => sendOne(row)}
                      >
                        <MessageCircle className="w-3.5 h-3.5 mr-1.5" />
                        Send
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              {unsentCount > 0 && (
                <div className="px-4 py-3 border-t border-border bg-muted/20 text-xs text-muted-foreground flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
                  Click each "Send" to open WhatsApp for that parent. Browsers block opening many windows at once.
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function SendRemindersPanel() {
  const { instituteId } = useInstituteContext();
  const { logNotification } = useNotifications();
  const [rows, setRows] = useState<PendingFeeRow[]>([]);
  const [loadingRows, setLoadingRows] = useState(true);
  const [sending, setSending] = useState<Set<string>>(new Set());
  const [template, setTemplate] = useState<"short" | "detailed">("short");

  const load = useCallback(async () => {
    if (!instituteId) return;
    setLoadingRows(true);
    const monthStart = currentMonthStart();
    const { data, error } = await supabase
      .from("fees")
      .select(`
        id, month, amount_due, amount_paid,
        students(id, name, parent_id, parents(id, name, phone, whatsapp_opt_in))
      `)
      .eq("institute_id", instituteId)
      .lte("month", monthStart)
      .order("month", { ascending: false });

    if (error) { toast.error(error.message); setLoadingRows(false); return; }

    const pending: PendingFeeRow[] = [];
    for (const f of data ?? []) {
      const balance = f.amount_due - f.amount_paid;
      if (balance <= 0) continue;
      const student = (f.students as unknown) as { id: string; name: string; parent_id: string | null; parents?: { id: string; name: string; phone: string; whatsapp_opt_in: boolean } | null } | null;
      if (!student?.parents?.phone) continue;
      if (student.parents.whatsapp_opt_in === false) continue;
      pending.push({
        feeId: f.id,
        studentId: student.id,
        studentName: student.name,
        parentId: student.parents.id,
        parentName: student.parents.name,
        parentPhone: student.parents.phone,
        month: f.month,
        balance,
        sent: false,
      });
    }
    setRows(pending);
    setLoadingRows(false);
  }, [instituteId]);

  useEffect(() => { load(); }, [load]);

  const buildMessage = (row: PendingFeeRow) => {
    const month = new Date(row.month + "T00:00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    if (template === "short") {
      return `Dear ${row.parentName}, ${row.studentName}'s fee of ${formatINR(row.balance)} for ${month} is due. Please pay at the earliest. - coachOS`;
    }
    return `Dear ${row.parentName},\n\nThis is a reminder that ${row.studentName}'s fee of ${formatINR(row.balance)} for the month of ${month} is still pending.\n\nKindly make the payment at your earliest convenience.\n\nFor any queries, please contact us.\n\nThank you,\ncoachOS`;
  };

  const sendOne = async (row: PendingFeeRow) => {
    setSending((s) => new Set(s).add(row.feeId));
    const msg = buildMessage(row);
    window.open(whatsappLink(row.parentPhone, msg), "_blank");
    if (row.parentId) {
      await logNotification({
        student_id: row.studentId,
        parent_id: row.parentId,
        type: "fee_reminder",
        channel: "whatsapp",
        message_body: msg,
      });
    }
    setRows((prev) => prev.map((r) => r.feeId === row.feeId ? { ...r, sent: true } : r));
    setSending((s) => { const next = new Set(s); next.delete(row.feeId); return next; });
  };

  const unsentRows = rows.filter((r) => !r.sent);
  const sentCount = rows.filter((r) => r.sent).length;

  return (
    <div className="rounded-xl border border-card-border bg-card shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-border flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Send className="w-4 h-4 text-green-600" />
          <p className="text-sm font-semibold text-foreground">Send Fee Reminders</p>
        </div>
        <span className="text-xs text-muted-foreground">via WhatsApp</span>
        <div className="ml-auto flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Template:</span>
          <div className="flex rounded-md border border-border overflow-hidden">
            <button
              onClick={() => setTemplate("short")}
              className={`px-2.5 py-1 text-xs font-medium transition-colors ${template === "short" ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-muted"}`}
            >Short</button>
            <button
              onClick={() => setTemplate("detailed")}
              className={`px-2.5 py-1 text-xs font-medium transition-colors ${template === "detailed" ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-muted"}`}
            >Detailed</button>
          </div>
        </div>
      </div>

      {loadingRows ? (
        <div className="p-4 space-y-2">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 gap-2 text-muted-foreground">
          <CheckCircle2 className="w-9 h-9 text-green-500 opacity-60" />
          <p className="text-sm font-medium">All fees are cleared — no reminders needed!</p>
        </div>
      ) : (
        <>
          {sentCount > 0 && (
            <div className="px-4 py-2 bg-green-50 border-b border-green-100 text-xs text-green-700 font-medium">
              ✓ {sentCount} reminder{sentCount !== 1 ? "s" : ""} sent this session
            </div>
          )}
          <div className="divide-y divide-border max-h-80 overflow-y-auto">
            {rows.map((row) => (
              <div
                key={row.feeId}
                className={`flex items-center gap-3 px-4 py-3 transition-colors ${row.sent ? "bg-green-50/50" : "hover:bg-muted/20"}`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground truncate">{row.studentName}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <Phone className="w-3 h-3 text-muted-foreground flex-shrink-0" />
                    <span className="text-xs text-muted-foreground">{row.parentName} · {row.parentPhone}</span>
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-sm font-bold text-red-600">{formatINR(row.balance)}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(row.month + "T00:00:00").toLocaleDateString("en-IN", { month: "short", year: "numeric" })}
                  </p>
                </div>
                {row.sent ? (
                  <div className="flex items-center gap-1 text-green-600 flex-shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                    <span className="text-xs font-medium">Sent</span>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs flex-shrink-0 border-green-300 text-green-700 hover:bg-green-50"
                    disabled={sending.has(row.feeId)}
                    onClick={() => sendOne(row)}
                  >
                    <MessageCircle className="w-3.5 h-3.5 mr-1.5" />
                    Send
                  </Button>
                )}
              </div>
            ))}
          </div>
          {unsentRows.length > 0 && (
            <div className="px-4 py-3 border-t border-border bg-muted/20 flex items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                <AlertCircle className="w-3.5 h-3.5 inline mr-1 text-amber-500" />
                {unsentRows.length} reminder{unsentRows.length !== 1 ? "s" : ""} pending
              </p>
              <p className="text-xs text-muted-foreground">Click each "Send" to open WhatsApp</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function Notifications() {
  const [tab, setTab] = useState<"send" | "broadcast" | "log">("send");
  const [typeFilter, setTypeFilter] = useState("");
  const [channelFilter, setChannelFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const { notifications, loading, stats } = useNotifications({
    type: typeFilter || undefined,
    channel: channelFilter || undefined,
    from: dateFrom || undefined,
    to: dateTo ? `${dateTo}T23:59:59` : undefined,
  });

  const totalPages = Math.ceil(notifications.length / ITEMS_PER_PAGE);
  const paginated = notifications.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const statCards = [
    { label: "Sent This Month", value: stats.totalMonth, icon: TrendingUp, color: "text-primary", bg: "bg-primary/10" },
    { label: "WhatsApp", value: stats.whatsapp, icon: MessageCircle, color: "text-green-600", bg: "bg-green-50" },
    { label: "Email", value: stats.email, icon: Mail, color: "text-blue-600", bg: "bg-blue-50" },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-foreground tracking-tight">Notifications</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Send messages to parents and view history</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {statCards.map((c) => (
          <div key={c.label} className="bg-card border border-card-border rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-muted-foreground">{c.label}</p>
                <p className="text-2xl font-bold text-foreground mt-1">{c.value}</p>
              </div>
              <div className={`w-10 h-10 rounded-lg ${c.bg} flex items-center justify-center flex-shrink-0`}>
                <c.icon className={`w-5 h-5 ${c.color}`} />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex gap-1 p-1 bg-muted rounded-lg w-fit">
        <button
          onClick={() => setTab("send")}
          className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all flex items-center gap-2 ${tab === "send" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
        >
          <Send className="w-3.5 h-3.5" />
          Fee Reminders
        </button>
        <button
          onClick={() => setTab("broadcast")}
          className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all flex items-center gap-2 ${tab === "broadcast" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
        >
          <Radio className="w-3.5 h-3.5" />
          Batch Broadcast
        </button>
        <button
          onClick={() => setTab("log")}
          className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all flex items-center gap-2 ${tab === "log" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
        >
          <Bell className="w-3.5 h-3.5" />
          Message Log
        </button>
      </div>

      {tab === "send" && <SendRemindersPanel />}

      {tab === "broadcast" && <BatchBroadcastPanel />}

      {tab === "log" && (
        <>
          <div className="flex flex-col sm:flex-row gap-2">
            <Select value={typeFilter} onValueChange={(v) => { setTypeFilter(v === "all" ? "" : v); setPage(1); }}>
              <SelectTrigger className="sm:w-44">
                <SelectValue placeholder="All types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="fee_reminder">Fee Reminder</SelectItem>
                <SelectItem value="attendance_alert">Attendance Alert</SelectItem>
                <SelectItem value="attendance_report">Attendance Report</SelectItem>
                <SelectItem value="general">General</SelectItem>
              </SelectContent>
            </Select>
            <Select value={channelFilter} onValueChange={(v) => { setChannelFilter(v === "all" ? "" : v); setPage(1); }}>
              <SelectTrigger className="sm:w-40">
                <SelectValue placeholder="All channels" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All channels</SelectItem>
                <SelectItem value="whatsapp">WhatsApp</SelectItem>
                <SelectItem value="email">Email</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex gap-2">
              <Input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} className="flex-1 sm:w-36" />
              <Input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} className="flex-1 sm:w-36" />
            </div>
          </div>

          <div className="rounded-xl border border-card-border bg-card shadow-sm overflow-hidden">
            {loading ? (
              <div className="p-4 space-y-3">
                {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
              </div>
            ) : paginated.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-3">
                <Bell className="w-10 h-10 opacity-20" />
                <p className="font-medium">No notifications found</p>
              </div>
            ) : (
              <>
                <div className="sm:hidden divide-y divide-border">
                  {paginated.map((n) => (
                    <div key={n.id} className="px-4 py-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-foreground truncate">
                          {(n.students as { name: string } | null)?.name ?? "—"}
                        </p>
                        <span className="text-xs text-muted-foreground whitespace-nowrap flex-shrink-0">
                          {new Date(n.sent_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-medium text-foreground">
                          {TYPE_LABELS[n.type ?? ""] ?? (n.type ?? "—")}
                        </span>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize ${CHANNEL_STYLES[n.channel ?? ""] ?? "bg-muted text-muted-foreground"}`}>
                          {n.channel ?? "—"}
                        </span>
                      </div>
                      {n.message_body && (
                        <p className="text-xs text-muted-foreground line-clamp-2">{n.message_body}</p>
                      )}
                    </div>
                  ))}
                </div>

                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-sm min-w-[480px]">
                    <thead>
                      <tr className="border-b border-border bg-muted/30">
                        <th className="text-left px-4 py-3 font-semibold text-muted-foreground whitespace-nowrap">Date</th>
                        <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Student</th>
                        <th className="text-left px-4 py-3 font-semibold text-muted-foreground hidden md:table-cell">Parent</th>
                        <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Type</th>
                        <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Channel</th>
                        <th className="text-left px-4 py-3 font-semibold text-muted-foreground hidden lg:table-cell">Message</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {paginated.map((n) => (
                        <tr key={n.id} className="hover:bg-muted/20">
                          <td className="px-4 py-3 text-muted-foreground whitespace-nowrap text-xs">
                            <div>{new Date(n.sent_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}</div>
                            <div>{new Date(n.sent_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</div>
                          </td>
                          <td className="px-4 py-3 text-sm">
                            {(n.students as { name: string } | null)?.name ?? <span className="text-muted-foreground">—</span>}
                          </td>
                          <td className="px-4 py-3 hidden md:table-cell text-sm">
                            {(n.parents as { name: string } | null)?.name ?? <span className="text-muted-foreground">—</span>}
                          </td>
                          <td className="px-4 py-3">
                            <span className="text-xs font-medium text-foreground">
                              {TYPE_LABELS[n.type ?? ""] ?? (n.type ?? "—")}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize ${CHANNEL_STYLES[n.channel ?? ""] ?? "bg-muted text-muted-foreground"}`}>
                              {n.channel ?? "—"}
                            </span>
                          </td>
                          <td className="px-4 py-3 hidden lg:table-cell max-w-[200px]">
                            <p className="truncate text-xs text-muted-foreground">{n.message_body ?? "—"}</p>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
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
        </>
      )}
    </div>
  );
}
