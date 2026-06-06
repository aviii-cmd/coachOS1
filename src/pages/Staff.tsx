import { useState, useEffect, useCallback } from "react";
import { Users, UserPlus, Trash2, Copy, CheckCircle2, ShieldCheck, Shield, AlertCircle } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useInstituteContext } from "@/context/InstituteContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";

interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: string;
  user_id: string | null;
  created_at: string;
}

function generateCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 8; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

const ROLE_LABELS: Record<string, string> = { admin: "Admin", staff: "Staff" };
const ROLE_DESCRIPTIONS: Record<string, string> = {
  admin: "Full access except staff management",
  staff: "Attendance, students, fees (read-only delete disabled)",
};

export default function Staff() {
  const { instituteId, institute, isOwner } = useInstituteContext();
  const [members, setMembers] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [selectedRole, setSelectedRole] = useState<"admin" | "staff">("staff");
  const [saving, setSaving] = useState(false);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  const loadMembers = useCallback(async () => {
    if (!instituteId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("staff_members")
      .select("*")
      .eq("institute_id", instituteId)
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    setMembers(data ?? []);
    setLoading(false);
  }, [instituteId]);

  useEffect(() => { loadMembers(); }, [loadMembers]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instituteId) return;
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const code = generateCode();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      const { error: invErr } = await supabase.from("invites").insert({
        code,
        email: email.trim().toLowerCase(),
        expires_at: expiresAt,
        institute_id: instituteId,
        staff_role: selectedRole,
        label: `Staff invite – ${name.trim()}`,
      });
      if (invErr) throw invErr;

      const { error: staffErr } = await supabase.from("staff_members").insert({
        institute_id: instituteId,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        role: selectedRole,
        user_id: null,
      });
      if (staffErr) throw staffErr;

      setGeneratedCode(code);
      setName("");
      setEmail("");
      setSelectedRole("staff");
      await loadMembers();
      toast.success("Staff member invited!");
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to add staff member");
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (id: string) => {
    setRemoving(id);
    const { error } = await supabase.from("staff_members").delete().eq("id", id);
    if (error) { toast.error(error.message); setRemoving(null); return; }
    toast.success("Staff member removed");
    setMembers((prev) => prev.filter((m) => m.id !== id));
    setRemoving(null);
  };

  const copyCode = async (code: string) => {
    await navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  if (!isOwner) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3 text-muted-foreground">
        <ShieldCheck className="w-12 h-12 opacity-20" />
        <p className="font-medium">Owner access required</p>
        <p className="text-sm text-center max-w-xs">Only the institute owner can manage staff members.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight">Staff</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Manage who has access to {institute?.name}</p>
        </div>
        {!showAdd && (
          <Button onClick={() => { setShowAdd(true); setGeneratedCode(null); }} className="flex items-center gap-2">
            <UserPlus className="w-4 h-4" />
            Add staff member
          </Button>
        )}
      </div>

      {showAdd && (
        <div className="rounded-xl border border-card-border bg-card shadow-sm p-5 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-foreground">Invite a staff member</p>
            <button
              onClick={() => { setShowAdd(false); setGeneratedCode(null); }}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Cancel
            </button>
          </div>

          {generatedCode ? (
            <div className="space-y-4">
              <div className="rounded-lg bg-green-50 border border-green-200 p-4 space-y-3">
                <div className="flex items-center gap-2 text-green-700">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                  <p className="text-sm font-semibold">Invite created! Share this code with the staff member.</p>
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-center font-mono text-2xl tracking-[0.3em] font-bold text-green-800 bg-white border border-green-200 rounded-lg px-4 py-3">
                    {generatedCode}
                  </code>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => copyCode(generatedCode)}
                    className="border-green-300 text-green-700 hover:bg-green-50 flex-shrink-0"
                  >
                    {copiedCode ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </Button>
                </div>
                <p className="text-xs text-green-600">They sign up at the coachOS login page using this code. Valid for 7 days.</p>
              </div>
              <Button onClick={() => { setGeneratedCode(null); }} variant="outline" className="w-full">
                Invite another person
              </Button>
            </div>
          ) : (
            <form onSubmit={handleAdd} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="staff-name">Full name</Label>
                  <Input
                    id="staff-name"
                    placeholder="Priya Sharma"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="staff-email">Email address</Label>
                  <Input
                    id="staff-email"
                    type="email"
                    placeholder="priya@institute.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Role</Label>
                <div className="grid grid-cols-2 gap-3">
                  {(["admin", "staff"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setSelectedRole(r)}
                      className={`rounded-lg border p-3 text-left transition-all ${
                        selectedRole === r
                          ? "border-primary bg-primary/5 ring-1 ring-primary"
                          : "border-border hover:border-muted-foreground/40"
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        {r === "admin" ? <ShieldCheck className="w-4 h-4 text-primary" /> : <Shield className="w-4 h-4 text-muted-foreground" />}
                        <span className="text-sm font-semibold text-foreground">{ROLE_LABELS[r]}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">{ROLE_DESCRIPTIONS[r]}</p>
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2 pt-1">
                <Button type="submit" disabled={saving || !name.trim() || !email.trim()} className="flex-1">
                  {saving ? (
                    <span className="flex items-center gap-2">
                      <span className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                      Creating invite...
                    </span>
                  ) : "Generate invite code"}
                </Button>
                <Button type="button" variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
              </div>
            </form>
          )}
        </div>
      )}

      <div className="rounded-xl border border-card-border bg-card shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center gap-2">
          <Users className="w-4 h-4 text-muted-foreground" />
          <p className="text-sm font-semibold text-foreground">Current staff</p>
          {members.length > 0 && (
            <span className="ml-auto text-xs text-muted-foreground">{members.length} member{members.length !== 1 ? "s" : ""}</span>
          )}
        </div>

        {loading ? (
          <div className="p-4 space-y-3">
            {[1, 2].map((i) => <Skeleton key={i} className="h-14 w-full" />)}
          </div>
        ) : members.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 gap-2 text-muted-foreground">
            <Users className="w-9 h-9 opacity-20" />
            <p className="text-sm font-medium">No staff members yet</p>
            <p className="text-xs text-center max-w-xs">Add staff members to let them access the institute data without full owner access.</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {members.map((member) => (
              <div key={member.id} className="flex items-center gap-3 px-4 py-3">
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <span className="text-xs font-semibold text-primary">
                    {member.name[0]?.toUpperCase() ?? "?"}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-medium text-foreground">{member.name}</p>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      member.role === "admin" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                    }`}>
                      {ROLE_LABELS[member.role] ?? member.role}
                    </span>
                    {!member.user_id && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium flex items-center gap-1">
                        <AlertCircle className="w-2.5 h-2.5" />
                        Pending
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">{member.email}</p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10 flex-shrink-0"
                  disabled={removing === member.id}
                  onClick={() => handleRemove(member.id)}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-muted-foreground" />
          <p className="text-sm font-semibold text-foreground">Role permissions</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 text-xs text-muted-foreground">
          <div>
            <span className="font-medium text-foreground">Admin</span> — can do everything except manage staff and view this page.
          </div>
          <div>
            <span className="font-medium text-foreground">Staff</span> — can view students, mark attendance, and record fees. Cannot delete records.
          </div>
        </div>
      </div>
    </div>
  );
}
