import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import {
  ShieldCheck, KeyRound, Copy, Trash2, Plus, CheckCircle2,
  Clock, XCircle, Users, Building2, RefreshCw, LogOut
} from "lucide-react";
import { CoachOSIcon } from "@/components/ui/CoachOSIcon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";

interface Invite {
  id: string;
  code: string;
  label: string | null;
  email: string | null;
  used_at: string | null;
  used_by_email: string | null;
  expires_at: string | null;
  created_at: string;
}

interface Stats {
  total_institutes: number;
  total_students: number;
  total_invites: number;
  used_invites: number;
}

function generateCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  const arr = new Uint8Array(8);
  crypto.getRandomValues(arr);
  for (let i = 0; i < 8; i++) {
    code += chars[arr[i] % chars.length];
  }
  return code;
}

function InviteStatusBadge({ invite }: { invite: Invite }) {
  if (invite.used_at) {
    return (
      <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium">
        <CheckCircle2 className="w-3 h-3" /> Used
      </span>
    );
  }
  if (invite.expires_at && new Date(invite.expires_at) < new Date()) {
    return (
      <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-medium">
        <XCircle className="w-3 h-3" /> Expired
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700 font-medium">
      <Clock className="w-3 h-3" /> Active
    </span>
  );
}

export default function Admin() {
  const [session, setSession] = useState<{ email?: string } | null>(null);
  const [adminEmail] = useState(import.meta.env.VITE_ADMIN_EMAIL ?? "");
  const [authorized, setAuthorized] = useState<boolean | null>(null);

  const [invites, setInvites] = useState<Invite[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newExpiry, setNewExpiry] = useState("");
  const [newCode, setNewCode] = useState(generateCode());
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const email = data.session?.user.email;
      setSession({ email });
      if (!adminEmail) {
        setAuthorized(true);
      } else {
        setAuthorized(email === adminEmail);
      }
    });
  }, [adminEmail]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [{ data: inv }, { data: iCount }, { data: sCount }] = await Promise.all([
      supabase.from("invites").select("*").order("created_at", { ascending: false }),
      supabase.from("institutes").select("id", { count: "exact", head: false }),
      supabase.from("students").select("id", { count: "exact", head: false }),
    ]);
    setInvites(inv ?? []);
    const total = inv?.length ?? 0;
    const used = (inv ?? []).filter((i) => i.used_at).length;
    setStats({
      total_institutes: iCount?.length ?? 0,
      total_students: sCount?.length ?? 0,
      total_invites: total,
      used_invites: used,
    });
    setLoading(false);
  }, []);

  useEffect(() => {
    if (authorized) fetchData();
  }, [authorized, fetchData]);

  const handleCreate = async () => {
    setCreating(true);
    const { error } = await supabase.from("invites").insert({
      code: newCode,
      label: newLabel.trim() || null,
      email: newEmail.trim().toLowerCase() || null,
      expires_at: newExpiry || null,
    });
    setCreating(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`Invite code ${newCode} created`);
    setShowCreate(false);
    setNewLabel("");
    setNewEmail("");
    setNewExpiry("");
    setNewCode(generateCode());
    await fetchData();
  };

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code).then(() => toast.success(`Copied: ${code}`));
  };

  const deleteInvite = async (id: string, code: string) => {
    const { error } = await supabase.from("invites").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success(`Invite ${code} deleted`);
    await fetchData();
  };

  const handleLogout = () => supabase.auth.signOut();

  if (authorized === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!authorized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="max-w-sm w-full text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-red-50 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-7 h-7 text-red-500" />
          </div>
          <p className="text-lg font-semibold text-foreground">Access Denied</p>
          <p className="text-sm text-muted-foreground">
            This page is restricted to coachOS administrators.
            {session?.email && <><br />You're signed in as <strong>{session.email}</strong>.</>}
          </p>
          <Button variant="outline" size="sm" onClick={handleLogout}>
            <LogOut className="w-4 h-4 mr-2" /> Sign out
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="bg-sidebar border-b border-sidebar-border sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center gap-3">
          <CoachOSIcon className="w-8 h-8 text-sidebar-primary" />
          <span className="text-sidebar-foreground font-bold text-lg">coachOS Admin</span>
          <Badge variant="outline" className="ml-2 text-xs border-sidebar-border text-sidebar-foreground/60">
            {session?.email}
          </Badge>
          <div className="flex-1" />
          <button onClick={() => fetchData()} className="p-2 rounded-lg text-sidebar-foreground/50 hover:bg-sidebar-accent transition-colors" title="Refresh">
            <RefreshCw className="w-4 h-4" />
          </button>
          <button onClick={handleLogout} className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm text-sidebar-foreground/60 hover:bg-sidebar-accent transition-colors">
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        {/* Stats */}
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
          </div>
        ) : stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: "Institutes", value: stats.total_institutes, icon: Building2, color: "text-primary", bg: "bg-primary/10" },
              { label: "Total Students", value: stats.total_students, icon: Users, color: "text-green-600", bg: "bg-green-50" },
              { label: "Invites Created", value: stats.total_invites, icon: KeyRound, color: "text-amber-600", bg: "bg-amber-50" },
              { label: "Invites Used", value: stats.used_invites, icon: CheckCircle2, color: "text-blue-600", bg: "bg-blue-50" },
            ].map((c) => (
              <div key={c.label} className="bg-card border border-card-border rounded-xl p-4 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-muted-foreground">{c.label}</p>
                    <p className="text-2xl font-bold text-foreground mt-1">{c.value}</p>
                  </div>
                  <div className={`w-9 h-9 rounded-lg ${c.bg} flex items-center justify-center flex-shrink-0`}>
                    <c.icon className={`w-4 h-4 ${c.color}`} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Invite codes */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-foreground">Invite Codes</h2>
              <p className="text-sm text-muted-foreground">Only people with a valid code can sign up</p>
            </div>
            <Button onClick={() => { setNewCode(generateCode()); setShowCreate(true); }}>
              <Plus className="w-4 h-4 mr-1.5" /> Generate Code
            </Button>
          </div>

          <div className="rounded-xl border border-card-border bg-card shadow-sm overflow-hidden">
            {loading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((i) => <Skeleton key={i} className="h-14 w-full" />)}
              </div>
            ) : invites.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 text-muted-foreground gap-3">
                <KeyRound className="w-10 h-10 opacity-20" />
                <p className="font-medium">No invite codes yet</p>
                <p className="text-sm text-center max-w-xs">Generate invite codes to share with coaching institutes you want to onboard.</p>
                <Button onClick={() => { setNewCode(generateCode()); setShowCreate(true); }}>Generate first code</Button>
              </div>
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/30">
                        <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Code</th>
                        <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Label</th>
                        <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Restricted to</th>
                        <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Status</th>
                        <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Used by</th>
                        <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Expires</th>
                        <th className="text-right px-4 py-3 font-semibold text-muted-foreground">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {invites.map((inv) => (
                        <tr key={inv.id} className="hover:bg-muted/20">
                          <td className="px-4 py-3">
                            <span className="font-mono font-bold text-foreground tracking-wider text-sm">{inv.code}</span>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground text-sm max-w-[160px] truncate">
                            {inv.label ?? <span className="italic opacity-50">—</span>}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground text-xs">
                            {inv.email ?? <span className="italic opacity-50">Anyone</span>}
                          </td>
                          <td className="px-4 py-3"><InviteStatusBadge invite={inv} /></td>
                          <td className="px-4 py-3 text-muted-foreground text-xs">
                            {inv.used_by_email ?? <span className="italic opacity-50">—</span>}
                            {inv.used_at && (
                              <div className="text-xs opacity-60">
                                {new Date(inv.used_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground text-xs">
                            {inv.expires_at
                              ? new Date(inv.expires_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
                              : <span className="italic opacity-50">Never</span>}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              {!inv.used_at && (
                                <button
                                  onClick={() => copyCode(inv.code)}
                                  className="p-1.5 rounded-md text-primary hover:bg-primary/10 transition-colors"
                                  title="Copy code"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                onClick={() => deleteInvite(inv.id, inv.code)}
                                className="p-1.5 rounded-md text-destructive hover:bg-destructive/10 transition-colors"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile cards */}
                <div className="sm:hidden divide-y divide-border">
                  {invites.map((inv) => (
                    <div key={inv.id} className="p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-foreground tracking-wider text-base">{inv.code}</span>
                        <InviteStatusBadge invite={inv} />
                      </div>
                      {inv.label && <p className="text-sm text-muted-foreground">{inv.label}</p>}
                      {inv.used_by_email && (
                        <p className="text-xs text-muted-foreground">
                          Used by: {inv.used_by_email}
                        </p>
                      )}
                      <div className="flex gap-2 pt-1">
                        {!inv.used_at && (
                          <Button size="sm" variant="outline" className="h-7 text-xs flex-1" onClick={() => copyCode(inv.code)}>
                            <Copy className="w-3 h-3 mr-1" /> Copy
                          </Button>
                        )}
                        <Button size="sm" variant="outline" className="h-7 text-xs text-destructive border-destructive/30" onClick={() => deleteInvite(inv.id, inv.code)}>
                          <Trash2 className="w-3 h-3 mr-1" /> Delete
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Instructions */}
        <div className="rounded-xl border border-card-border bg-card shadow-sm p-5 space-y-3">
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-primary" />
            How invite codes work
          </h3>
          <div className="space-y-2 text-sm text-muted-foreground">
            <p>1. Click <strong>Generate Code</strong> → add a label (e.g. customer name) → copy the code</p>
            <p>2. Send the code to the coaching institute via WhatsApp or email</p>
            <p>3. They enter the code on the signup page — it's single-use and marks as "Used" once registered</p>
            <p>4. You can optionally lock a code to a specific email address, or set an expiry date</p>
          </div>
        </div>
      </div>

      {/* Create dialog */}
      <Dialog open={showCreate} onOpenChange={(o) => !o && setShowCreate(false)}>
        <DialogContent className="max-w-md mx-4">
          <DialogHeader>
            <DialogTitle>Generate Invite Code</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="flex items-center gap-3 p-3 rounded-lg bg-primary/5 border border-primary/20">
              <span className="font-mono font-bold text-primary text-xl tracking-widest flex-1 text-center">{newCode}</span>
              <button onClick={() => setNewCode(generateCode())} className="p-1.5 rounded-md hover:bg-primary/10 text-primary" title="Regenerate">
                <RefreshCw className="w-4 h-4" />
              </button>
              <button onClick={() => copyCode(newCode)} className="p-1.5 rounded-md hover:bg-primary/10 text-primary" title="Copy">
                <Copy className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <Label>Label (optional)</Label>
              <Input
                placeholder="e.g. Sharma Academy — ₹999/mo plan"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">Private note — only you can see this</p>
            </div>

            <div className="space-y-1.5">
              <Label>Restrict to email (optional)</Label>
              <Input
                type="email"
                placeholder="owner@sharmaaacademy.com"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">Leave empty to allow any email</p>
            </div>

            <div className="space-y-1.5">
              <Label>Expires on (optional)</Label>
              <Input
                type="date"
                value={newExpiry}
                min={new Date().toISOString().split("T")[0]}
                onChange={(e) => setNewExpiry(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">Leave empty for no expiry</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={creating}>
              {creating ? "Creating..." : "Create Invite"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
