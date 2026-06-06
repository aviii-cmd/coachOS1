import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { useInstituteContext } from "@/context/InstituteContext";
import { toast } from "sonner";

export interface AttendanceRecord {
  id: string;
  student_id: string;
  batch_id: string;
  date: string;
  status: "present" | "absent" | "late";
  institute_id?: string | null;
  students?: { name: string; phone: string | null } | null;
  batches?: { name: string } | null;
}

export function useAttendance(batchId?: string, date?: string) {
  const { instituteId } = useInstituteContext();
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchRecords = useCallback(async () => {
    if (!batchId || !date || !instituteId) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("attendance")
        .select("*, students(name, phone)")
        .eq("batch_id", batchId)
        .eq("date", date)
        .eq("institute_id", instituteId);
      if (error) throw error;
      setRecords(data ?? []);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to load attendance");
    } finally {
      setLoading(false);
    }
  }, [batchId, date, instituteId]);

  useEffect(() => { fetchRecords(); }, [fetchRecords]);

  const upsertAttendance = async (
    studentId: string,
    bId: string,
    d: string,
    status: "present" | "absent" | "late"
  ) => {
    if (!instituteId) return false;
    const { error } = await supabase
      .from("attendance")
      .upsert(
        { student_id: studentId, batch_id: bId, date: d, status, institute_id: instituteId },
        { onConflict: "student_id,date" }
      );
    if (error) { toast.error(error.message); return false; }
    setRecords((prev) => {
      const existing = prev.find((r) => r.student_id === studentId);
      if (existing) return prev.map((r) => r.student_id === studentId ? { ...r, status } : r);
      return [...prev, { id: crypto.randomUUID(), student_id: studentId, batch_id: bId, date: d, status, students: null, batches: null }];
    });
    return true;
  };

  const bulkUpsertAttendance = async (
    rows: Array<{ studentId: string; status: "present" | "absent" | "late" }>,
    bId: string,
    d: string
  ) => {
    if (!instituteId || rows.length === 0) return false;
    const payload = rows.map(({ studentId, status }) => ({
      student_id: studentId,
      batch_id: bId,
      date: d,
      status,
      institute_id: instituteId,
    }));
    const { error } = await supabase
      .from("attendance")
      .upsert(payload, { onConflict: "student_id,date" });
    if (error) { toast.error(error.message); return false; }
    setRecords((prev) => {
      const updated = [...prev];
      for (const { studentId, status } of rows) {
        const idx = updated.findIndex((r) => r.student_id === studentId);
        if (idx !== -1) {
          updated[idx] = { ...updated[idx], status };
        } else {
          updated.push({ id: crypto.randomUUID(), student_id: studentId, batch_id: bId, date: d, status, students: null, batches: null });
        }
      }
      return updated;
    });
    return true;
  };

  return { records, loading, refetch: fetchRecords, upsertAttendance, bulkUpsertAttendance };
}

export function useAttendanceHistory(batchId?: string, month?: string) {
  const { instituteId } = useInstituteContext();
  const [history, setHistory] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchHistory = useCallback(async () => {
    if (!batchId || !month || !instituteId) return;
    setLoading(true);
    try {
      const [year, mon] = month.split("-");
      const startDate = `${year}-${mon}-01`;
      const endDate = new Date(Number(year), Number(mon), 0).toISOString().split("T")[0];
      const { data, error } = await supabase
        .from("attendance")
        .select("*")
        .eq("batch_id", batchId)
        .eq("institute_id", instituteId)
        .gte("date", startDate)
        .lte("date", endDate);
      if (error) throw error;
      setHistory(data ?? []);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to load history");
    } finally {
      setLoading(false);
    }
  }, [batchId, month, instituteId]);

  useEffect(() => { fetchHistory(); }, [fetchHistory]);
  return { history, loading, refetch: fetchHistory };
}

export function useRecentAttendance(limit = 10) {
  const { instituteId } = useInstituteContext();
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!instituteId) { setLoading(false); return; }
    supabase
      .from("attendance")
      .select("*, students(name), batches(name)")
      .eq("institute_id", instituteId)
      .order("created_at", { ascending: false })
      .limit(limit)
      .then(({ data, error }) => {
        if (!error) setRecords(data ?? []);
        setLoading(false);
      });
  }, [limit, instituteId]);

  return { records, loading };
}
