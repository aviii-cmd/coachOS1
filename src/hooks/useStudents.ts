import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { useInstituteContext } from "@/context/InstituteContext";
import { toast } from "sonner";

export interface Student {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  batch_id: string | null;
  parent_id: string | null;
  fee_plan: string;
  enrolled_at: string;
  is_active: boolean;
  created_at: string;
  institute_id: string | null;
  batches?: { name: string; monthly_fee: number } | null;
  parents?: { name: string; phone: string } | null;
}

export interface StudentInput {
  name: string;
  phone?: string;
  email?: string;
  batch_id?: string | null;
  parent_id?: string | null;
  fee_plan?: string;
  enrolled_at?: string;
  is_active?: boolean;
}

export function useStudents(activeOnly = false) {
  const { instituteId } = useInstituteContext();
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchStudents = useCallback(async () => {
    if (!instituteId) { setStudents([]); setLoading(false); return; }
    setLoading(true);
    try {
      let q = supabase
        .from("students")
        .select("*, batches(name, monthly_fee), parents(name, phone)")
        .eq("institute_id", instituteId)
        .order("name");
      if (activeOnly) q = q.eq("is_active", true);
      const { data, error } = await q;
      if (error) throw error;
      setStudents(data ?? []);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to load students");
    } finally {
      setLoading(false);
    }
  }, [instituteId, activeOnly]);

  useEffect(() => { fetchStudents(); }, [fetchStudents]);

  const createStudent = async (input: StudentInput) => {
    if (!instituteId) return null;
    const { data, error } = await supabase
      .from("students")
      .insert([{ ...input, institute_id: instituteId }])
      .select()
      .single();
    if (error) { toast.error(error.message); return null; }
    toast.success("Student added");
    await fetchStudents();
    return data;
  };

  const updateStudent = async (id: string, input: Partial<StudentInput>) => {
    const { error } = await supabase.from("students").update(input).eq("id", id);
    if (error) { toast.error(error.message); return false; }
    toast.success("Student updated");
    await fetchStudents();
    return true;
  };

  const deleteStudent = async (id: string) => {
    const { error } = await supabase.from("students").delete().eq("id", id);
    if (error) { toast.error(error.message); return false; }
    toast.success("Student deleted");
    await fetchStudents();
    return true;
  };

  const toggleActive = async (id: string, is_active: boolean) => {
    const { error } = await supabase.from("students").update({ is_active }).eq("id", id);
    if (error) { toast.error(error.message); return false; }
    await fetchStudents();
    return true;
  };

  return { students, loading, refetch: fetchStudents, createStudent, updateStudent, deleteStudent, toggleActive };
}
