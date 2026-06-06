import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { useInstituteContext } from "@/context/InstituteContext";
import { toast } from "sonner";

export interface NotificationLog {
  id: string;
  student_id: string | null;
  parent_id: string | null;
  type: string | null;
  channel: string | null;
  message_body: string | null;
  sent_at: string;
  status: string;
  institute_id?: string | null;
  students?: { name: string } | null;
  parents?: { name: string } | null;
}

export function useNotifications(filters?: { type?: string; channel?: string; from?: string; to?: string }) {
  const { instituteId } = useInstituteContext();
  const [notifications, setNotifications] = useState<NotificationLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ totalMonth: 0, whatsapp: 0, email: 0 });

  const fetchNotifications = useCallback(async () => {
    if (!instituteId) { setNotifications([]); setLoading(false); return; }
    setLoading(true);
    try {
      let q = supabase
        .from("notifications_log")
        .select("*, students(name), parents(name)")
        .eq("institute_id", instituteId)
        .order("sent_at", { ascending: false })
        .limit(100);

      if (filters?.type) q = q.eq("type", filters.type);
      if (filters?.channel) q = q.eq("channel", filters.channel);
      if (filters?.from) q = q.gte("sent_at", filters.from);
      if (filters?.to) q = q.lte("sent_at", filters.to);

      const { data, error } = await q;
      if (error) throw error;
      setNotifications(data ?? []);

      const now = new Date();
      const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
      const thisMonth = (data ?? []).filter((n) => n.sent_at >= monthStart);
      setStats({
        totalMonth: thisMonth.length,
        whatsapp: thisMonth.filter((n) => n.channel === "whatsapp").length,
        email: thisMonth.filter((n) => n.channel === "email").length,
      });
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to load notifications");
    } finally {
      setLoading(false);
    }
  }, [instituteId, filters?.type, filters?.channel, filters?.from, filters?.to]);

  useEffect(() => { fetchNotifications(); }, [fetchNotifications]);

  const logNotification = async (entry: {
    student_id?: string;
    parent_id?: string;
    type: string;
    channel: string;
    message_body: string;
  }) => {
    if (!instituteId) return false;
    const { error } = await supabase
      .from("notifications_log")
      .insert([{ ...entry, status: "sent", institute_id: instituteId }]);
    if (error) { toast.error(error.message); return false; }
    await fetchNotifications();
    return true;
  };

  return { notifications, loading, stats, refetch: fetchNotifications, logNotification };
}
