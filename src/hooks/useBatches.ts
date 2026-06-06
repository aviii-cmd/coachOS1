import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { useInstituteContext } from "@/context/InstituteContext";
import { toast } from "sonner";

export interface Batch {
  id: string;
  name: string;
  subject: string;
  schedule: string;
  teacher_name: string | null;
  monthly_fee: number;
  created_at: string;
  institute_id: string | null;
  student_count?: number;
}

export interface BatchInput {
  name: string;
  subject: string;
  schedule: string;
  teacher_name?: string;
  monthly_fee: number;
}

export function useBatches() {
  const { instituteId } = useInstituteContext();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchBatches = useCallback(async () => {
    if (!instituteId) { setBatches([]); setLoading(false); return; }
    setLoading(true);
    try {
      const { data: batchData, error: batchErr } = await supabase
        .from("batches")
        .select("*")
        .eq("institute_id", instituteId)
        .order("created_at", { ascending: false });
      if (batchErr) throw batchErr;

      const { data: studentCounts, error: countErr } = await supabase
        .from("students")
        .select("batch_id")
        .eq("institute_id", instituteId)
        .eq("is_active", true);
      if (countErr) throw countErr;

      const countMap: Record<string, number> = {};
      for (const s of studentCounts ?? []) {
        if (s.batch_id) countMap[s.batch_id] = (countMap[s.batch_id] ?? 0) + 1;
      }

      setBatches(
        (batchData ?? []).map((b) => ({ ...b, student_count: countMap[b.id] ?? 0 }))
      );
      setError(null);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to load batches";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [instituteId]);

  useEffect(() => { fetchBatches(); }, [fetchBatches]);

  const createBatch = async (input: BatchInput) => {
    if (!instituteId) return null;
    const { data, error } = await supabase
      .from("batches")
      .insert([{ ...input, institute_id: instituteId }])
      .select()
      .single();
    if (error) { toast.error(error.message); return null; }
    toast.success("Batch created");
    await fetchBatches();
    return data;
  };

  const updateBatch = async (id: string, input: Partial<BatchInput>) => {
    const { error } = await supabase.from("batches").update(input).eq("id", id);
    if (error) { toast.error(error.message); return false; }
    toast.success("Batch updated");
    await fetchBatches();
    return true;
  };

  const deleteBatch = async (id: string) => {
    const { error } = await supabase.from("batches").delete().eq("id", id);
    if (error) { toast.error(error.message); return false; }
    toast.success("Batch deleted");
    await fetchBatches();
    return true;
  };

  return { batches, loading, error, refetch: fetchBatches, createBatch, updateBatch, deleteBatch };
}
