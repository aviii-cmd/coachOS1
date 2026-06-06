import { useState, useEffect, useMemo } from "react";
import { CalendarCheck, Share2, CheckCheck, XCircle, Clock, Download } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useBatches } from "@/hooks/useBatches";
import { useAttendance, useAttendanceHistory } from "@/hooks/useAttendance";
import { useNotifications } from "@/hooks/useNotifications";
import { attendancePercent } from "@/lib/utils";
import { exportToExcel } from "@/lib/exportExcel";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";

type AttStatus = "present" | "absent" | "late";

const STATUS_STYLES: Record<AttStatus, string> = {
  present: "bg-green-600 text-white border-green-600",
  absent: "bg-red-500 text-white border-red-500",
  late: "bg-amber-500 text-white border-amber-500",
};
const STATUS_OUTLINE: Record<AttStatus, string> = {
  present: "border-green-300 text-green-700 hover:bg-green-50",
  absent: "border-red-300 text-red-700 hover:bg-red-50",
  late: "border-amber-300 text-amber-700 hover:bg-amber-50",
};
const STATUS_ABBREV: Record<AttStatus, string> = {
  present: "P",
  absent: "A",
  late: "L",
};
const dotColor: Record<string, string> = {
  present: "bg-green-500",
  absent: "bg-red-400",
  late: "bg-amber-400",
};

export default function Attendance() {
  const { batches } = useBatches();
  const { logNotification } = useNotifications();
  const [batchId, setBatchId] = useState(() => localStorage.getItem("att_last_batch") ?? "");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });

  const [students, setStudents] = useState<{ id: string; name: string; phone: string | null }[]>([]);
  const [saving, setSaving] = useState<string | null>(null);
  const [bulkSaving, setBulkSaving] = useState(false);

  useEffect(() => {
    if (batchId) localStorage.setItem("att_last_batch", batchId);
  }, [batchId]);

  const { records, loading, upsertAttendance, bulkUpsertAttendance } = useAttendance(batchId || undefined, date);
  const { history, loading: histLoading } = useAttendanceHistory(batchId || undefined, calMonth);

  useEffect(() => {
    if (!batchId) { setStudents([]); return; }
    supabase
      .from("students")
      .select("id, name, phone")
      .eq("batch_id", batchId)
      .eq("is_active", true)
      .order("name")
      .then(({ data }) => setStudents(data ?? []));
  }, [batchId]);

  const statusMap = useMemo(() => {
    const m: Record<string, AttStatus> = {};
    for (const r of records) m[r.student_id] = r.status;
    return m;
  }, [records]);

  const studentMonthlyPct = useMemo(() => {
    const m: Record<string, number | null> = {};
    for (const s of students) {
      const sRecords = history.filter((r) => r.student_id === s.id);
      if (sRecords.length === 0) { m[s.id] = null; continue; }
      const present = sRecords.filter((r) => r.status === "present").length;
      m[s.id] = attendancePercent(present, sRecords.length);
    }
    return m;
  }, [students, history]);

  const handleMark = async (studentId: string, status: AttStatus) => {
    if (!batchId) return;
    setSaving(studentId);
    const ok = await upsertAttendance(studentId, batchId, date, status);
    if (ok) toast.success(`Marked ${status}`, { duration: 1200 });
    setSaving(null);
  };

  const handleMarkAll = async (status: AttStatus) => {
    if (!batchId || students.length === 0) return;
    setBulkSaving(true);
    const rows = students.map((s) => ({ studentId: s.id, status }));
    const ok = await bulkUpsertAttendance(rows, batchId, date);
    if (ok) toast.success(`${students.length} students marked ${status}`);
    setBulkSaving(false);
  };

  const presentStudents = students.filter((s) => statusMap[s.id] === "present");
  const absentStudents = students.filter((s) => statusMap[s.id] === "absent");
  const lateStudents = students.filter((s) => statusMap[s.id] === "late");
  const unmarked = students.filter((s) => !statusMap[s.id]);
  const selectedBatch = batches.find((b) => b.id === batchId);

  const handleSendReport = async () => {
    if (!selectedBatch) return;
    const msg = `Attendance for ${selectedBatch.name} on ${date} — Present: ${presentStudents.map((s) => s.name).join(", ") || "None"}. Absent: ${absentStudents.map((s) => s.name).join(", ") || "None"}. - coachOS`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank");
    await logNotification({ type: "attendance_report", channel: "whatsapp", message_body: msg });
    toast.success("Report shared and logged");
  };

  const [calYear, calMonthNum] = calMonth.split("-").map(Number);
  const daysInMonth = new Date(calYear, calMonthNum, 0).getDate();
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  const calMap = useMemo(() => {
    const m: Record<string, Record<string, AttStatus>> = {};
    for (const r of history) {
      const day = new Date(r.date + "T00:00:00").getDate().toString();
      if (!m[r.student_id]) m[r.student_id] = {};
      m[r.student_id][day] = r.status;
    }
    return m;
  }, [history]);

  const handleExportHistory = () => {
    if (!students.length) return;
    const batchName = selectedBatch?.name ?? "batch";
    const monthLabel = new Date(`${calMonth}-01`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    const data = students.map((s) => {
      const sm = calMap[s.id] ?? {};
      const present = Object.values(sm).filter((v) => v === "present").length;
      const absent = Object.values(sm).filter((v) => v === "absent").length;
      const late = Object.values(sm).filter((v) => v === "late").length;
      const total = Object.keys(sm).length;
      const row: Record<string, string | number> = {
        Student: s.name,
        Present: present,
        Absent: absent,
        Late: late,
        "Total Days": total,
        "%": total > 0 ? Math.round((present / total) * 100) : 0,
      };
      for (const day of days) {
        const st = sm[String(day)];
        row[String(day)] = st ? STATUS_ABBREV[st] : "-";
      }
      return row;
    });
    exportToExcel(data, `attendance_${batchName}_${calMonth}`, monthLabel);
    toast.success("Attendance exported to Excel");
  };

  const markedCount = presentStudents.length + absentStudents.length + lateStudents.length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-foreground tracking-tight">Attendance</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Mark and track student attendance</p>
      </div>

      <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
        <Select value={batchId} onValueChange={setBatchId}>
          <SelectTrigger className="w-full sm:w-52">
            <SelectValue placeholder="Select a batch" />
          </SelectTrigger>
          <SelectContent>
            {batches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="flex gap-2">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="flex-1 h-9 px-3 text-sm rounded-md border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
          {batchId && (
            <Button variant="outline" size="sm" onClick={handleSendReport} className="flex-shrink-0">
              <Share2 className="w-3.5 h-3.5 mr-1.5" /> Report
            </Button>
          )}
        </div>
      </div>

      {!batchId ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground gap-3">
          <CalendarCheck className="w-12 h-12 opacity-20" />
          <p className="font-medium">Select a batch to mark attendance</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-2">
            {[
              { label: "Present", count: presentStudents.length, color: "bg-green-100 text-green-700 border-green-200" },
              { label: "Absent", count: absentStudents.length, color: "bg-red-100 text-red-700 border-red-200" },
              { label: "Late", count: lateStudents.length, color: "bg-amber-100 text-amber-700 border-amber-200" },
              { label: "Total", count: students.length, color: "bg-muted text-muted-foreground border-border" },
            ].map(({ label, count, color }) => (
              <div key={label} className={`flex flex-col sm:flex-row items-center justify-center sm:justify-start sm:gap-2 px-2 sm:px-3 py-2 rounded-lg border text-sm font-medium ${color}`}>
                <span className="text-lg sm:text-base font-bold">{count}</span>
                <span className="text-xs sm:text-sm font-normal opacity-75">{label}</span>
              </div>
            ))}
          </div>

          {students.length > 0 && (
            <div className="rounded-xl border border-card-border bg-card shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex items-center gap-3 flex-wrap">
                <p className="text-sm font-semibold text-foreground">
                  {new Date(date + "T00:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
                </p>
                <div className="ml-auto flex items-center gap-2 flex-wrap">
                  <span className="text-xs text-muted-foreground font-medium">Mark all:</span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs border-green-300 text-green-700 hover:bg-green-50"
                    disabled={bulkSaving}
                    onClick={() => handleMarkAll("present")}
                  >
                    <CheckCheck className="w-3.5 h-3.5 mr-1" /> Present
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs border-amber-300 text-amber-700 hover:bg-amber-50"
                    disabled={bulkSaving}
                    onClick={() => handleMarkAll("late")}
                  >
                    <Clock className="w-3.5 h-3.5 mr-1" /> Late
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs border-red-300 text-red-700 hover:bg-red-50"
                    disabled={bulkSaving}
                    onClick={() => handleMarkAll("absent")}
                  >
                    <XCircle className="w-3.5 h-3.5 mr-1" /> Absent
                  </Button>
                </div>
              </div>

              {loading ? (
                <div className="p-4 space-y-3">
                  {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
                </div>
              ) : students.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground gap-2">
                  <p className="text-sm">No active students in this batch</p>
                </div>
              ) : (
                <>
                  <div className="divide-y divide-border">
                    {students.map((s) => {
                      const current = statusMap[s.id];
                      const isSaving = saving === s.id || bulkSaving;
                      const pct = studentMonthlyPct[s.id];
                      return (
                        <div key={s.id} className={`flex items-center gap-3 px-4 py-3 transition-colors ${current ? "" : "bg-muted/10"}`}>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-foreground truncate">{s.name}</p>
                            <div className="flex items-center gap-2">
                              {s.phone && <p className="text-xs text-muted-foreground">{s.phone}</p>}
                              {pct !== null && (
                                <span className={`text-xs font-medium ${pct >= 75 ? "text-green-600" : pct >= 50 ? "text-amber-600" : "text-red-500"}`}>
                                  {pct}% this month
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex gap-1.5 flex-shrink-0">
                            {(["present", "absent", "late"] as AttStatus[]).map((status) => {
                              const isActive = current === status;
                              return (
                                <button
                                  key={status}
                                  disabled={isSaving}
                                  onClick={() => handleMark(s.id, status)}
                                  className={`w-9 h-9 sm:w-auto sm:px-3 sm:py-1.5 text-xs font-bold rounded-md border transition-all
                                    ${isActive ? STATUS_STYLES[status] : `bg-transparent ${STATUS_OUTLINE[status]}`}
                                    ${isSaving ? "opacity-40 cursor-not-allowed" : ""}`}
                                  title={status}
                                >
                                  <span className="sm:hidden">{STATUS_ABBREV[status]}</span>
                                  <span className="hidden sm:inline capitalize">{status}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="px-4 py-2.5 border-t border-border bg-muted/20 text-xs text-muted-foreground flex items-center gap-2">
                    {markedCount === students.length && students.length > 0
                      ? <span className="text-green-600 font-medium">✓ All {students.length} students marked</span>
                      : <span>{markedCount}/{students.length} marked · {unmarked.length} remaining</span>
                    }
                  </div>
                </>
              )}
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <h2 className="text-base font-semibold text-foreground">Monthly History</h2>
              <div className="flex items-center gap-2">
                <input
                  type="month"
                  value={calMonth}
                  onChange={(e) => setCalMonth(e.target.value)}
                  className="h-8 px-3 text-sm rounded-md border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
                {students.length > 0 && history.length > 0 && (
                  <Button variant="outline" size="sm" onClick={handleExportHistory} className="h-8 text-xs flex-shrink-0">
                    <Download className="w-3.5 h-3.5 mr-1.5" /> Export
                  </Button>
                )}
              </div>
            </div>

            <div className="flex gap-4 text-xs text-muted-foreground">
              {[["bg-green-500", "Present (P)"], ["bg-red-400", "Absent (A)"], ["bg-amber-400", "Late (L)"]].map(([color, label]) => (
                <div key={label} className="flex items-center gap-1.5">
                  <span className={`w-2.5 h-2.5 rounded-full ${color} inline-block`} />
                  {label}
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-card-border bg-card shadow-sm overflow-x-auto">
              {histLoading ? (
                <div className="p-4"><Skeleton className="h-40 w-full" /></div>
              ) : students.length === 0 ? null : (
                <table className="min-w-max w-full text-xs">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="sticky left-0 bg-card z-10 text-left px-4 py-2.5 font-semibold text-muted-foreground min-w-[130px] shadow-[1px_0_0_0_hsl(var(--border))]">Student</th>
                      {days.map((d) => (
                        <th key={d} className="px-1.5 py-2.5 font-semibold text-muted-foreground text-center min-w-[24px]">{d}</th>
                      ))}
                      <th className="px-3 py-2.5 font-semibold text-muted-foreground text-center min-w-[40px]">%</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {students.map((s) => {
                      const sm = calMap[s.id] ?? {};
                      const present = Object.values(sm).filter((v) => v === "present").length;
                      const total = Object.keys(sm).length;
                      const pct = total > 0 ? attendancePercent(present, total) : null;
                      return (
                        <tr key={s.id} className="hover:bg-muted/20">
                          <td className="sticky left-0 bg-card z-10 px-4 py-2.5 font-medium text-foreground shadow-[1px_0_0_0_hsl(var(--border))]">{s.name}</td>
                          {days.map((d) => {
                            const st = sm[String(d)];
                            return (
                              <td key={d} className="px-1.5 py-2.5 text-center">
                                {st ? (
                                  <span className={`inline-block w-2.5 h-2.5 rounded-full ${dotColor[st]}`} title={st} />
                                ) : (
                                  <span className="inline-block w-2 h-2 rounded-full bg-border/50" />
                                )}
                              </td>
                            );
                          })}
                          <td className="px-3 py-2.5 text-center font-semibold text-foreground">
                            {pct !== null ? (
                              <span className={pct >= 75 ? "text-green-600" : pct >= 50 ? "text-amber-600" : "text-red-500"}>
                                {pct}%
                              </span>
                            ) : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
