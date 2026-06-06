import { useState, useEffect } from "react";
import { useRoute } from "wouter";
import { supabase } from "@/lib/supabase";
import { IndianRupee, CalendarCheck, BookOpen, Phone, AlertCircle, Loader2 } from "lucide-react";
import { CoachOSLogo } from "@/components/ui/CoachOSIcon";
import { formatINR, currentMonthStart } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

interface PortalData {
  parent: { id: string; name: string; phone: string };
  student: {
    id: string;
    name: string;
    is_active: boolean;
    fee_plan: string;
    enrolled_at: string;
    batches?: { name: string; subject: string; schedule: string } | null;
  };
  attendance: { date: string; status: string }[];
  fees: { id: string; month: string; amount_due: number; amount_paid: number }[];
}

function AttendanceBar({ records }: { records: { date: string; status: string }[] }) {
  if (records.length === 0) return <p className="text-sm text-muted-foreground">No attendance recorded this month</p>;
  const sorted = [...records].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div className="flex flex-wrap gap-1">
      {sorted.map((r) => (
        <div
          key={r.date}
          title={`${r.date} — ${r.status}`}
          className={`w-7 h-7 rounded-md text-xs font-bold flex items-center justify-center
            ${r.status === "present" ? "bg-green-100 text-green-700" :
              r.status === "absent" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}
        >
          {new Date(r.date + "T00:00:00").getDate()}
        </div>
      ))}
    </div>
  );
}

export default function ParentPortal() {
  const [, params] = useRoute("/parent-portal/:token");
  const token = params?.token;

  const [data, setData] = useState<PortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) { setError("Invalid link"); setLoading(false); return; }
    loadPortalData(token);
  }, [token]);

  const loadPortalData = async (tok: string) => {
    setLoading(true);
    setError(null);
    try {
      const { data: parent, error: pErr } = await supabase
        .from("parents")
        .select("id, name, phone")
        .eq("portal_token", tok)
        .maybeSingle();

      if (pErr) throw pErr;
      if (!parent) { setError("This link is invalid or has expired. Ask your coach for a new link."); setLoading(false); return; }

      const { data: student, error: sErr } = await supabase
        .from("students")
        .select("id, name, is_active, fee_plan, enrolled_at, batches(name, subject, schedule)")
        .eq("parent_id", parent.id)
        .eq("is_active", true)
        .maybeSingle();

      if (sErr) throw sErr;
      if (!student) { setError("No active student linked to your account yet. Contact your coach."); setLoading(false); return; }

      const monthStart = currentMonthStart();

      const [{ data: attendance }, { data: fees }] = await Promise.all([
        supabase.from("attendance").select("date, status").eq("student_id", student.id).gte("date", monthStart),
        supabase.from("fees").select("id, month, amount_due, amount_paid").eq("student_id", student.id).order("month", { ascending: false }).limit(6),
      ]);

      setData({
        parent,
        student: student as unknown as PortalData["student"],
        attendance: attendance ?? [],
        fees: fees ?? [],
      });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load data");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-sm">Loading your portal…</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="max-w-sm w-full rounded-2xl border border-card-border bg-card shadow-md p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-red-50 flex items-center justify-center mx-auto">
            <AlertCircle className="w-7 h-7 text-red-500" />
          </div>
          <div>
            <p className="font-semibold text-foreground text-lg">Link Not Found</p>
            <p className="text-sm text-muted-foreground mt-2">{error ?? "Something went wrong"}</p>
          </div>
          <div className="text-xs text-muted-foreground border-t border-border pt-4">
            Powered by <span className="font-semibold text-primary">coachOS</span>
          </div>
        </div>
      </div>
    );
  }

  const { parent, student, attendance, fees } = data;
  const presentCount = attendance.filter((r) => r.status === "present").length;
  const absentCount = attendance.filter((r) => r.status === "absent").length;
  const lateCount = attendance.filter((r) => r.status === "late").length;
  const totalDays = attendance.length;
  const attendancePct = totalDays > 0 ? Math.round((presentCount / totalDays) * 100) : null;

  const pendingFees = fees.filter((f) => f.amount_paid < f.amount_due);
  const totalPending = pendingFees.reduce((s, f) => s + (f.amount_due - f.amount_paid), 0);

  const batch = student.batches as { name: string; subject: string; schedule: string } | null;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="bg-sidebar text-sidebar-foreground">
        <div className="max-w-lg mx-auto px-4 py-5 flex items-center gap-3">
          <CoachOSLogo
            iconClassName="w-8 h-8 text-sidebar-primary"
            textClassName="text-sidebar-foreground text-lg"
          />
          <span className="text-xs text-sidebar-foreground/60 mt-0.5">Parent Portal</span>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-5 space-y-4">
        {/* Welcome card */}
        <div className="rounded-2xl border border-card-border bg-card shadow-sm p-5">
          <p className="text-sm text-muted-foreground">Welcome back,</p>
          <p className="text-xl font-bold text-foreground mt-0.5">{parent.name}</p>
          <div className="flex items-center gap-2 mt-3">
            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
              <span className="text-sm font-bold text-primary">{student.name[0]}</span>
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">{student.name}</p>
              {batch && <p className="text-xs text-muted-foreground">{batch.name}</p>}
            </div>
            <Badge variant={student.is_active ? "default" : "outline"} className="ml-auto text-xs">
              {student.is_active ? "Active" : "Inactive"}
            </Badge>
          </div>
        </div>

        {/* Batch info */}
        {batch && (
          <div className="rounded-xl border border-card-border bg-card shadow-sm p-4 flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0">
              <BookOpen className="w-4.5 h-4.5 text-blue-600" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">{batch.name}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{batch.subject}</p>
              <p className="text-xs text-muted-foreground">{batch.schedule}</p>
            </div>
          </div>
        )}

        {/* Fee alert */}
        {totalPending > 0 && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-red-800">
                {formatINR(totalPending)} pending
              </p>
              <p className="text-xs text-red-600 mt-0.5">
                {pendingFees.length} fee{pendingFees.length !== 1 ? "s" : ""} unpaid — please contact your coach to make payment
              </p>
            </div>
          </div>
        )}

        {/* This month attendance */}
        <div className="rounded-xl border border-card-border bg-card shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center gap-2">
            <CalendarCheck className="w-4 h-4 text-primary" />
            <p className="text-sm font-semibold text-foreground">This Month's Attendance</p>
            {attendancePct !== null && (
              <span className={`ml-auto text-xs font-bold px-2 py-0.5 rounded-full
                ${attendancePct >= 75 ? "bg-green-100 text-green-700" : attendancePct >= 50 ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-700"}`}>
                {attendancePct}%
              </span>
            )}
          </div>
          <div className="p-4 space-y-4">
            {totalDays === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-2">No attendance recorded this month yet</p>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <div className="text-center py-3 rounded-lg bg-green-50 border border-green-100">
                    <p className="text-2xl font-bold text-green-700">{presentCount}</p>
                    <p className="text-xs text-green-600">Present</p>
                  </div>
                  <div className="text-center py-3 rounded-lg bg-red-50 border border-red-100">
                    <p className="text-2xl font-bold text-red-700">{absentCount}</p>
                    <p className="text-xs text-red-600">Absent</p>
                  </div>
                  <div className="text-center py-3 rounded-lg bg-amber-50 border border-amber-100">
                    <p className="text-2xl font-bold text-amber-700">{lateCount}</p>
                    <p className="text-xs text-amber-600">Late</p>
                  </div>
                </div>
                <AttendanceBar records={attendance} />
              </>
            )}
          </div>
        </div>

        {/* Fee history */}
        <div className="rounded-xl border border-card-border bg-card shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center gap-2">
            <IndianRupee className="w-4 h-4 text-primary" />
            <p className="text-sm font-semibold text-foreground">Fee History</p>
            <span className="text-xs text-muted-foreground ml-auto">Last 6 months</span>
          </div>
          {fees.length === 0 ? (
            <div className="px-4 py-6 text-center text-sm text-muted-foreground">No fee records yet</div>
          ) : (
            <div className="divide-y divide-border">
              {fees.map((f) => {
                const isPaid = f.amount_paid >= f.amount_due;
                const balance = Math.max(0, f.amount_due - f.amount_paid);
                return (
                  <div key={f.id} className="flex items-center justify-between px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {new Date(f.month + "T00:00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Due: {formatINR(f.amount_due)}
                        {f.amount_paid > 0 && ` · Paid: ${formatINR(f.amount_paid)}`}
                      </p>
                    </div>
                    <div className="text-right">
                      {isPaid ? (
                        <span className="text-xs font-semibold text-green-700 bg-green-100 px-2 py-1 rounded-full">Paid ✓</span>
                      ) : (
                        <span className="text-xs font-semibold text-red-700 bg-red-100 px-2 py-1 rounded-full">
                          {formatINR(balance)} due
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Contact info */}
        <div className="rounded-xl border border-card-border bg-card shadow-sm p-4 flex items-center gap-3">
          <Phone className="w-4 h-4 text-muted-foreground flex-shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">Your registered number</p>
            <p className="text-sm font-medium text-foreground">{parent.phone}</p>
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground pb-4">
          Powered by <span className="font-semibold text-primary">coachOS</span>
        </p>
      </div>
    </div>
  );
}
