import { createContext, useContext, useState, useEffect, useCallback } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export type StaffRole = "owner" | "admin" | "staff";

export interface Institute {
  id: string;
  name: string;
  owner_id: string;
  created_at: string;
}

interface InstituteContextValue {
  institute: Institute | null;
  instituteId: string | null;
  role: StaffRole | null;
  isOwner: boolean;
  loading: boolean;
  refetch: () => Promise<void>;
}

const InstituteContext = createContext<InstituteContextValue>({
  institute: null,
  instituteId: null,
  role: null,
  isOwner: false,
  loading: true,
  refetch: async () => {},
});

export function useInstituteContext() {
  return useContext(InstituteContext);
}

export function InstituteProvider({
  session,
  children,
}: {
  session: Session;
  children: React.ReactNode;
}) {
  const [institute, setInstitute] = useState<Institute | null>(null);
  const [role, setRole] = useState<StaffRole | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchInstitute = useCallback(async () => {
    setLoading(true);

    const { data: owned } = await supabase
      .from("institutes")
      .select("*")
      .eq("owner_id", session.user.id)
      .maybeSingle();

    if (owned) {
      setInstitute(owned);
      setRole("owner");
      setLoading(false);
      return;
    }

    const { data: staffRecord } = await supabase
      .from("staff_members")
      .select("role, institutes(*)")
      .eq("user_id", session.user.id)
      .maybeSingle();

    if (staffRecord) {
      setInstitute((staffRecord.institutes as unknown) as Institute);
      setRole(staffRecord.role as StaffRole);
    } else {
      setInstitute(null);
      setRole(null);
    }

    setLoading(false);
  }, [session.user.id]);

  useEffect(() => {
    fetchInstitute();
  }, [fetchInstitute]);

  return (
    <InstituteContext.Provider
      value={{
        institute,
        instituteId: institute?.id ?? null,
        role,
        isOwner: role === "owner",
        loading,
        refetch: fetchInstitute,
      }}
    >
      {children}
    </InstituteContext.Provider>
  );
}
