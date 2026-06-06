import { useEffect, useState } from "react";
import { Users, BookOpen, TrendingUp, AlertCircle, ArrowRight } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useRecentAttendance } from "@/hooks/useAttendance";
import { useOverdueFees, type Fee } from "@/hooks/useFees";
import { formatINR, formatDate, currentMonthStart } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

interface DashboardStats {
  totalStudents: number;
  totalBatches: number;
  feeCollected: number;
  pendingDues: number;
}

const STATUS_COLORS: Record<string, string> = {
  present: "bg-green-100 text-green-700",
  absent: "bg-red-100 text-red-700",
  late: "bg-amber-100 text-amber-700",
};

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const { records: recentAttendance, loading: attLoading } = useRecentAttendance(10);
  const { fees: overdueFees, loading: feesLoading, markPaid } = useOverdueFees(10);
  const [confirmFee, setConfirmFee] = useState<Fee | null>(null);
  const [marking, setMarking] = useState(false);

  useEffect(() => {
    const fetchStats = async () => {
      setStatsLoading(true);
      try {
        const [{ count: studentCount }, { count: batchCount }, feeResult] = await Promise.all([
          supabase.from("students").select("*", { count: "exact", head: true }).eq("is_active", true),
          supabase.from("batches").select("*", { count: "exact", head: true }),
          supabase.from("fees").select("amount_due,amount_paid").eq("month", currentMonthStart()),
        ]);
        const feeData = feeResult.data ?? [];
        const collected = feeData.reduce((s, f) => s + (f.amount_paid ?? 0), 0);
        const due = feeData.reduce((s, f) => s + (f.amount_due ?? 0), 0);
        setStats({ totalStudents: studentCount ?? 0, totalBatches: batchCount ?? 0, feeCollected: collected, pendingDues: Math.max(0, due - collected) });
      } catch {
        setStats({ totalStudents: 0, totalBatches: 0, feeCollected: 0, pendingDues: 0 });
      } finally {
        setStatsLoading(false);
      }
    };
    fetchStats();
  }, []);

  const statCards = [
    { label: "Active Students", value: stats?.totalStudents ?? 0, icon: Users, iconColor: "text-blue-600", iconBg: "bg-blue-50" },
    { label: "Total Batches", value: stats?.totalBatches ?? 0, icon: BookOpen, iconColor: "text-violet-600", iconBg: "bg-violet-50" },
    { label: "Fee Collected", value: formatINR(stats?.feeCollected ?? 0), icon: TrendingUp, iconColor: "text-green-600", iconBg: "bg-green-50" },
    { label: "Pending Dues", value: formatINR(stats?.pendingDues ?? 0), icon: AlertCircle, iconColor: "text-amber-600", iconBg: "bg-amber-50" },
  ];

  const monthLabel = new Date().toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const showOnboarding = !statsLoading && stats !== null && stats.totalStudents === 0 && stats.totalBatches === 0;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-foreground tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground mt-0.5">{monthLabel} overview</p>
      </div>

      {showOnboarding && (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-3">
          <p className="text-sm font-semibold text-foreground">Get started in 3 steps</p>
          <div className="grid sm:grid-cols-3 gap-2">
            {[
              { step: "1", label: "Create Batches", desc: "Define your classes with schedules and fees", href: "/batches" },
              { step: "2", label: "Add Students", desc: "Enrol students and assign them to batches", href: "/students" },
              { step: "3", label: "Generate Fees", desc: "Go to Fees and generate records for this month", href: "/fees" },
            ].map(({ step, label, desc, href }) => (
              <a
                key={step}
                href={href}
                className="flex items-start gap-3 p-3 rounded-lg bg-card border border-border hover:border-primary/40 hover:bg-primary/5 transition-colors group"
              >
                <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">{step}</span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground group-hover:text-primary transition-colors flex items-center gap-1">
                    {label} <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
                </div>
              </a>
            ))}
          </div>
        </div>
      )}


      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {statCards.map((card) => (
          <Card key={card.label} className="border-card-border shadow-sm">
            <CardContent className="p-4">
              {statsLoading ? (
                <div className="space-y-2"><Skeleton className="h-3 w-20" /><Skeleton className="h-7 w-14" /></div>
              ) : (
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-muted-foreground leading-tight">{card.label}</p>
                    <p className="text-xl sm:text-2xl font-bold text-foreground mt-1.5 truncate">{card.value}</p>
                  </div>
                  <div className={`w-9 h-9 rounded-lg ${card.iconBg} flex items-center justify-center flex-shrink-0`}>
                    <card.icon className={`w-4.5 h-4.5 ${card.iconColor}`} />
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Two-column panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Recent Attendance */}
        <Card className="border-card-border shadow-sm">
          <CardHeader className="pb-2 px-4 pt-4">
            <CardTitle className="text-sm font-semibold">Recent Attendance</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {attLoading ? (
              <div className="px-4 pb-4 space-y-2.5">
                {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-9 w-full" />)}
              </div>
            ) : recentAttendance.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-muted-foreground gap-2">
                <p className="text-sm">No attendance records yet</p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {recentAttendance.map((r) => (
                  <div key={r.id} className="flex items-center justify-between px-4 py-2.5 gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground truncate">
                        {(r.students as { name: string } | null)?.name ?? "—"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {(r.batches as { name: string } | null)?.name ?? "—"} · {formatDate(r.date)}
                      </p>
                    </div>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize flex-shrink-0 ${STATUS_COLORS[r.status] ?? "bg-muted text-muted-foreground"}`}>
                      {r.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Overdue Fees */}
        <Card className="border-card-border shadow-sm">
          <CardHeader className="pb-2 px-4 pt-4">
            <CardTitle className="text-sm font-semibold">Overdue Fees</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {feesLoading ? (
              <div className="px-4 pb-4 space-y-2.5">
                {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-9 w-full" />)}
              </div>
            ) : overdueFees.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-muted-foreground gap-2">
                <p className="text-sm">No overdue fees</p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {overdueFees.map((f) => (
                  <div key={f.id} className="flex items-center justify-between px-4 py-2.5 gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground truncate">
                        {(f.students as { name: string } | null)?.name ?? "—"}
                      </p>
                      <p className="text-xs text-red-500 font-medium">
                        {formatINR(f.amount_due - f.amount_paid)} overdue
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs h-7 flex-shrink-0"
                      onClick={() => setConfirmFee(f)}
                    >
                      Mark Paid
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Mark Paid confirmation */}
      <Dialog open={!!confirmFee} onOpenChange={(o) => !o && setConfirmFee(null)}>
        <DialogContent className="max-w-sm mx-4">
          <DialogHeader>
            <DialogTitle>Confirm Payment</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <p className="text-sm text-muted-foreground">
              Mark <span className="font-semibold text-foreground">
                {(confirmFee?.students as { name: string } | null)?.name ?? "this student"}
              </span>'s overdue fee as fully paid?
            </p>
            <div className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-muted/50 border border-border">
              <span className="text-sm text-muted-foreground">Amount</span>
              <span className="text-sm font-bold text-foreground">
                {confirmFee ? formatINR(confirmFee.amount_due - confirmFee.amount_paid) : "—"}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Payment mode will be recorded as <strong>cash</strong>. For partial payments or other modes, use the Fees page.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmFee(null)}>Cancel</Button>
            <Button
              disabled={marking}
              onClick={async () => {
                if (!confirmFee) return;
                setMarking(true);
                await markPaid(confirmFee.id);
                setMarking(false);
                setConfirmFee(null);
              }}
            >
              {marking ? "Saving..." : "Confirm Paid"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
