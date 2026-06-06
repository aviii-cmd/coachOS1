import { useState, useEffect } from "react";
import { Building2, ArrowRight, Users } from "lucide-react";
import { CoachOSLogo } from "@/components/ui/CoachOSIcon";
import { supabase } from "@/lib/supabase";
import { useInstituteContext } from "@/context/InstituteContext";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface PendingStaffRecord {
  id: string;
  role: string;
  institutes: { id: string; name: string } | null;
}

export default function Onboarding() {
  const { refetch } = useInstituteContext();
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingStaff, setCheckingStaff] = useState(true);
  const [pendingStaff, setPendingStaff] = useState<PendingStaffRecord | null>(null);
  const [joiningStaff, setJoiningStaff] = useState(false);

  useEffect(() => {
    const checkPendingStaff = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user?.email) { setCheckingStaff(false); return; }

      const { data } = await supabase
        .from("staff_members")
        .select("id, role, institutes(id, name)")
        .eq("email", user.email.toLowerCase())
        .is("user_id", null)
        .maybeSingle();

      if (data) setPendingStaff(data as unknown as PendingStaffRecord);
      setCheckingStaff(false);
    };
    checkPendingStaff();
  }, []);

  const handleJoinAsStaff = async () => {
    if (!pendingStaff) return;
    setJoiningStaff(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { error } = await supabase
        .from("staff_members")
        .update({ user_id: user.id })
        .eq("id", pendingStaff.id)
        .eq("email", user.email!.toLowerCase());

      if (error) throw error;
      toast.success(`Welcome! You've joined ${pendingStaff.institutes?.name ?? "the institute"}.`);
      await refetch();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to join institute");
    } finally {
      setJoiningStaff(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");
      const { error } = await supabase.from("institutes").insert([{
        name: trimmed,
        owner_id: user.id,
      }]);
      if (error) throw error;
      toast.success("Institute created! Welcome to CoachOS.");
      await refetch();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to create institute");
    } finally {
      setLoading(false);
    }
  };

  if (checkingStaff) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-muted-foreground">Setting up your account...</p>
        </div>
      </div>
    );
  }

  if (pendingStaff) {
    const ROLE_LABELS: Record<string, string> = { admin: "Admin", staff: "Staff" };
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="w-full max-w-sm space-y-8">
          <div className="flex flex-col items-center gap-3 text-center">
            <CoachOSLogo
              iconClassName="w-14 h-14 text-primary"
              textClassName="text-2xl text-foreground"
              className="flex-col gap-2"
            />
            <p className="text-sm text-muted-foreground">You've been invited to join an institute</p>
          </div>

          <div className="rounded-2xl border border-card-border bg-card shadow-sm p-6 space-y-5">
            <div className="flex items-center gap-3 pb-4 border-b border-border">
              <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
                <Users className="w-4 h-4 text-primary" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Join as {ROLE_LABELS[pendingStaff.role] ?? pendingStaff.role}</p>
                <p className="text-xs text-muted-foreground">{pendingStaff.institutes?.name ?? "Institute"}</p>
              </div>
            </div>

            <p className="text-sm text-muted-foreground">
              You've been invited to join <span className="font-semibold text-foreground">{pendingStaff.institutes?.name}</span> as{" "}
              <span className="font-semibold text-foreground">{ROLE_LABELS[pendingStaff.role] ?? pendingStaff.role}</span>.
              Click below to accept and get started.
            </p>

            <Button className="w-full" onClick={handleJoinAsStaff} disabled={joiningStaff}>
              {joiningStaff ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                  Joining...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  Accept & get started <ArrowRight className="w-4 h-4" />
                </span>
              )}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <CoachOSLogo
            iconClassName="w-14 h-14 text-primary"
            textClassName="text-2xl text-foreground"
            className="flex-col gap-2"
          />
          <p className="text-sm text-muted-foreground">Let's set up your coaching institute</p>
        </div>

        <div className="rounded-2xl border border-card-border bg-card shadow-sm p-6 space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-border">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
              <Building2 className="w-4 h-4 text-primary" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">Name your institute</p>
              <p className="text-xs text-muted-foreground">This is what students and parents will see</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="institute-name">Institute name</Label>
              <Input
                id="institute-name"
                placeholder="e.g. Brilliant Minds Academy"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoFocus
                className="text-base"
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading || !name.trim()}>
              {loading ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                  Creating...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  Get started <ArrowRight className="w-4 h-4" />
                </span>
              )}
            </Button>
          </form>
        </div>

        <p className="text-center text-xs text-muted-foreground">
          Your data is completely isolated — no other institute can see it.
        </p>
      </div>
    </div>
  );
}
