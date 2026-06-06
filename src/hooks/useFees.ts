import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { useInstituteContext } from "@/context/InstituteContext";
import { currentMonthStart } from "@/lib/utils";
import { toast } from "sonner";

export interface Fee {
  id: string;
  student_id: string;
  month: string;
  amount_due: number;
  amount_paid: number;
  paid_at: string | null;
  payment_mode: string | null;
  is_overdue: boolean;
  notes: string | null;
  created_at: string;
  institute_id?: string | null;
  students?: { name: string; batch_id: string | null; batches?: { name: string } | null } | null;
}

export interface FeeStats {
  collected: number;
  pending: number;
  totalOverdue: number;
  collectionRate: number;
}

export function useFees(filter: "month" | "all" | "overdue" = "month") {
  const { instituteId } = useInstituteContext();
  const [fees, setFees] = useState<Fee[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<FeeStats>({ collected: 0, pending: 0, totalOverdue: 0, collectionRate: 0 });

  const fetchFees = useCallback(async () => {
    if (!instituteId) { setFees([]); setLoading(false); return; }
    setLoading(true);
    try {
      let q = supabase
        .from("fees")
        .select("*, students(name, batch_id, batches(name), parents(phone))")
        .eq("institute_id", instituteId)
        .order("created_at", { ascending: false });

      const monthStart = currentMonthStart();
      if (filter === "month") q = q.eq("month", monthStart);
      if (filter === "overdue") q = q.lt("month", monthStart).filter("amount_paid", "lt", "amount_due");

      const { data, error } = await q;
      if (error) throw error;
      setFees(data ?? []);

      const monthFees = filter === "month"
        ? (data ?? [])
        : (await supabase.from("fees").select("amount_due,amount_paid").eq("institute_id", instituteId).eq("month", monthStart)).data ?? [];

      const collected = monthFees.reduce((s, f) => s + (f.amount_paid ?? 0), 0);
      const due = monthFees.reduce((s, f) => s + (f.amount_due ?? 0), 0);
      const pending = Math.max(0, due - collected);
      const rate = due > 0 ? Math.round((collected / due) * 100) : 0;

      const { data: overdueData } = await supabase
        .from("fees")
        .select("amount_due,amount_paid")
        .eq("institute_id", instituteId)
        .lt("month", monthStart);
      const totalOverdue = (overdueData ?? []).reduce(
        (s, f) => s + Math.max(0, (f.amount_due ?? 0) - (f.amount_paid ?? 0)),
        0
      );

      setStats({ collected, pending, totalOverdue, collectionRate: rate });
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to load fees");
    } finally {
      setLoading(false);
    }
  }, [filter, instituteId]);

  useEffect(() => { fetchFees(); }, [fetchFees]);

  const markPaid = async (id: string, amount_paid: number, payment_mode: string, paid_at: string, notes?: string) => {
    const { error } = await supabase
      .from("fees")
      .update({ amount_paid, payment_mode, paid_at, notes })
      .eq("id", id);
    if (error) { toast.error(error.message); return false; }
    toast.success("Fee marked as paid");
    await fetchFees();
    return true;
  };

  const generateFees = async (month: string) => {
    if (!instituteId) return 0;
    const { data: students, error: sErr } = await supabase
      .from("students")
      .select("id, batch_id, batches(monthly_fee)")
      .eq("institute_id", instituteId)
      .eq("is_active", true);
    if (sErr) { toast.error(sErr.message); return 0; }

    const rows = (students ?? [])
      .filter((s) => s.batch_id && s.batches)
      .map((s) => ({
        student_id: s.id,
        month,
        amount_due: (s.batches as unknown as { monthly_fee: number } | null)?.monthly_fee ?? 0,
        amount_paid: 0,
        is_overdue: false,
        institute_id: instituteId,
      }));

    const skipped = (students ?? []).filter((s) => !s.batch_id || !s.batches).length;

    if (rows.length === 0) {
      if (skipped > 0) {
        toast.info(`No fees generated — ${skipped} student${skipped !== 1 ? "s have" : " has"} no batch assigned yet`);
      } else {
        toast.info("No active students found");
      }
      return 0;
    }

    const { data, error } = await supabase
      .from("fees")
      .upsert(rows, { onConflict: "student_id,month", ignoreDuplicates: true })
      .select();
    if (error) { toast.error(error.message); return 0; }
    const created = data?.length ?? 0;
    const skipNote = skipped > 0 ? ` · ${skipped} student${skipped !== 1 ? "s" : ""} skipped (no batch)` : "";
    if (created === 0) {
      toast.info(`Fees already exist for all ${rows.length} student${rows.length !== 1 ? "s" : ""} this month${skipNote}`);
    } else {
      toast.success(`Created fee records for ${created} student${created !== 1 ? "s" : ""}${skipNote}`);
    }
    await fetchFees();
    return created;
  };

  const bulkMarkPaid = async (ids: string[], payment_mode: string, paid_at: string, notes?: string) => {
    const targets = fees.filter((f) => ids.includes(f.id) && f.amount_paid < f.amount_due);
    if (targets.length === 0) return false;
    const results = await Promise.all(
      targets.map((f) =>
        supabase
          .from("fees")
          .update({ amount_paid: f.amount_due, payment_mode, paid_at, notes: notes || null })
          .eq("id", f.id)
      )
    );
    const failed = results.filter((r) => r.error).length;
    if (failed > 0) {
      toast.error(`${failed} record${failed !== 1 ? "s" : ""} failed to update`);
    } else {
      toast.success(`Marked ${targets.length} fee${targets.length !== 1 ? "s" : ""} as paid`);
    }
    await fetchFees();
    return failed === 0;
  };

  return { fees, loading, stats, refetch: fetchFees, markPaid, bulkMarkPaid, generateFees };
}

export function useOverdueFees(limit = 10) {
  const { instituteId } = useInstituteContext();
  const [fees, setFees] = useState<Fee[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchOverdue = useCallback(async () => {
    if (!instituteId) { setLoading(false); return; }
    const monthStart = currentMonthStart();
    const { data, error } = await supabase
      .from("fees")
      .select("*, students(name, batch_id)")
      .eq("institute_id", instituteId)
      .lt("month", monthStart)
      .order("amount_due", { ascending: false })
      .limit(limit);
    if (!error) setFees((data ?? []).filter((f) => f.amount_paid < f.amount_due));
    setLoading(false);
  }, [limit, instituteId]);

  useEffect(() => { fetchOverdue(); }, [fetchOverdue]);

  const markPaid = async (id: string) => {
    const fee = fees.find((f) => f.id === id);
    if (!fee) return;
    const { error } = await supabase
      .from("fees")
      .update({ amount_paid: fee.amount_due, paid_at: new Date().toISOString().split("T")[0], payment_mode: "cash" })
      .eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Marked as paid");
    await fetchOverdue();
  };

  return { fees, loading, markPaid };
}
