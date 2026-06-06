import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { useInstituteContext } from "@/context/InstituteContext";
import { toast } from "sonner";

export interface Parent {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  whatsapp_opt_in: boolean;
  created_at: string;
  institute_id?: string | null;
  children?: { id: string; name: string; batch_id: string | null; batches?: { name: string } | null }[];
  child_count?: number;
}

export interface ParentInput {
  name: string;
  phone: string;
  email?: string;
  whatsapp_opt_in?: boolean;
}

export function useParents() {
  const { instituteId } = useInstituteContext();
  const [parents, setParents] = useState<Parent[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchParents = useCallback(async () => {
    if (!instituteId) { setParents([]); setLoading(false); return; }
    setLoading(true);
    try {
      const { data: parentData, error } = await supabase
        .from("parents")
        .select("*")
        .eq("institute_id", instituteId)
        .order("name");
      if (error) throw error;

      const { data: studentData } = await supabase
        .from("students")
        .select("id, name, batch_id, parent_id, batches(name)")
        .eq("institute_id", instituteId);

      const parentList = (parentData ?? []).map((p) => {
        const children = (studentData ?? []).filter((s) => s.parent_id === p.id);
        return { ...p, children, child_count: children.length };
      });

      setParents(parentList);
    } catch (e: unknown) {
      console.warn("Could not load parents:", e instanceof Error ? e.message : e);
    } finally {
      setLoading(false);
    }
  }, [instituteId]);

  useEffect(() => { fetchParents(); }, [fetchParents]);

  const createParent = async (input: ParentInput) => {
    if (!instituteId) return null;
    const { data, error } = await supabase
      .from("parents")
      .insert([{ ...input, institute_id: instituteId }])
      .select()
      .single();
    if (error) { toast.error(error.message); return null; }
    toast.success("Parent added");
    await fetchParents();
    return data;
  };

  const updateParent = async (id: string, input: Partial<ParentInput>) => {
    const { error } = await supabase.from("parents").update(input).eq("id", id);
    if (error) { toast.error(error.message); return false; }
    toast.success("Parent updated");
    await fetchParents();
    return true;
  };

  const deleteParent = async (id: string) => {
    const { error } = await supabase.from("parents").delete().eq("id", id);
    if (error) { toast.error(error.message); return false; }
    toast.success("Parent deleted");
    await fetchParents();
    return true;
  };

  return { parents, loading, refetch: fetchParents, createParent, updateParent, deleteParent };
}
