import { useState } from "react";
import { Settings2, Building2, Save, ShieldCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useInstituteContext } from "@/context/InstituteContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export default function Settings() {
  const { institute, isOwner, role, refetch } = useInstituteContext();

  const [name, setName] = useState(institute?.name ?? "");
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setSaving(true);
    const { error } = await supabase
      .from("institutes")
      .update({ name: trimmed })
      .eq("id", institute!.id);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Institute name updated");
    await refetch();
  };

  const ROLE_LABELS: Record<string, string> = { owner: "Owner", admin: "Admin", staff: "Staff" };

  return (
    <div className="space-y-5 max-w-lg">
      <div>
        <h1 className="text-2xl font-bold text-foreground tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Manage your institute configuration</p>
      </div>

      <div className="rounded-xl border border-card-border bg-card shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center gap-2">
          <Building2 className="w-4 h-4 text-muted-foreground" />
          <p className="text-sm font-semibold text-foreground">Institute</p>
        </div>
        <div className="p-5 space-y-4">
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="institute-name">Institute name</Label>
              <Input
                id="institute-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={!isOwner}
                required
              />
              {!isOwner && (
                <p className="text-xs text-muted-foreground">Only the owner can change the institute name.</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Institute ID</Label>
              <Input value={institute?.id ?? ""} readOnly className="font-mono text-xs text-muted-foreground" />
              <p className="text-xs text-muted-foreground">Used in parent portal links and API references.</p>
            </div>

            {isOwner && (
              <Button type="submit" disabled={saving || !name.trim() || name.trim() === institute?.name} className="flex items-center gap-2">
                <Save className="w-4 h-4" />
                {saving ? "Saving..." : "Save changes"}
              </Button>
            )}
          </form>
        </div>
      </div>

      <div className="rounded-xl border border-card-border bg-card shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-muted-foreground" />
          <p className="text-sm font-semibold text-foreground">Your account</p>
        </div>
        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Role</span>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
              role === "owner" ? "bg-primary/10 text-primary" :
              role === "admin" ? "bg-blue-100 text-blue-700" :
              "bg-muted text-muted-foreground"
            }`}>
              {ROLE_LABELS[role ?? ""] ?? role ?? "—"}
            </span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Institute</span>
            <span className="font-medium text-foreground">{institute?.name ?? "—"}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Member since</span>
            <span className="text-muted-foreground">
              {institute?.created_at
                ? new Date(institute.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
                : "—"}
            </span>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-2">
        <div className="flex items-center gap-2">
          <Settings2 className="w-4 h-4 text-muted-foreground" />
          <p className="text-sm font-semibold text-foreground">Extended institute profile</p>
        </div>
        <p className="text-xs text-muted-foreground">
          To store address, phone, email, and website for your institute, add these columns to the <code className="bg-muted px-1 rounded">institutes</code> table in Supabase:
        </p>
        <pre className="text-xs bg-muted rounded-lg p-3 overflow-x-auto text-muted-foreground leading-relaxed">{`ALTER TABLE institutes
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS website text;`}</pre>
      </div>
    </div>
  );
}
