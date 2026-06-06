import { useState } from "react";
import { KeyRound } from "lucide-react";
import { CoachOSLogo } from "@/components/ui/CoachOSIcon";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Mode = "signin" | "signup";

export default function Login() {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        // ── Validate invite code before creating account ──────────────────────
        const code = inviteCode.trim().toUpperCase();
        if (!code) { toast.error("An invite code is required to create an account."); setLoading(false); return; }

        const { data: invite, error: invErr } = await supabase
          .from("invites")
          .select("id, used_at, expires_at, email")
          .eq("code", code)
          .maybeSingle();

        if (invErr) throw invErr;
        if (!invite) { toast.error("Invalid invite code. Contact coachOS support to get access."); setLoading(false); return; }
        if (invite.used_at) { toast.error("This invite code has already been used."); setLoading(false); return; }
        if (invite.expires_at && new Date(invite.expires_at) < new Date()) { toast.error("This invite code has expired."); setLoading(false); return; }
        if (invite.email && invite.email.toLowerCase() !== email.toLowerCase()) {
          toast.error("This invite code is restricted to a different email address.");
          setLoading(false);
          return;
        }

        // ── Create account ────────────────────────────────────────────────────
        const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({ email, password });
        if (signUpErr) throw signUpErr;

        // ── Mark invite as used ───────────────────────────────────────────────
        await supabase
          .from("invites")
          .update({ used_at: new Date().toISOString(), used_by_email: email, used_by: signUpData.user?.id ?? null })
          .eq("id", invite.id);

        toast.success("Account created! Welcome to CoachOS.");
      }
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : mode === "signin" ? "Sign in failed" : "Sign up failed");
    } finally {
      setLoading(false);
    }
  };

  const switchMode = () => {
    setMode((m) => (m === "signin" ? "signup" : "signin"));
    setEmail("");
    setPassword("");
    setInviteCode("");
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-3">
          <CoachOSLogo
            iconClassName="w-12 h-12 text-primary"
            textClassName="text-2xl text-foreground"
            className="flex-col gap-2"
          />
          <p className="text-sm text-muted-foreground">Institute management platform</p>
        </div>

        <Card className="shadow-lg border-card-border">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">
              {mode === "signin" ? "Sign in" : "Create account"}
            </CardTitle>
            <CardDescription>
              {mode === "signin"
                ? "Enter your credentials to continue"
                : "You need an invite code to register"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="you@institute.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  data-testid="input-email"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  data-testid="input-password"
                />
                {mode === "signup" && (
                  <p className="text-xs text-muted-foreground">Minimum 6 characters</p>
                )}
              </div>

              {mode === "signup" && (
                <div className="space-y-1.5">
                  <Label htmlFor="invite-code" className="flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-primary" />
                    Invite Code *
                  </Label>
                  <Input
                    id="invite-code"
                    placeholder="e.g. A3K9X2M1"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    required
                    className="font-mono tracking-widest uppercase"
                    data-testid="input-invite-code"
                  />
                  <p className="text-xs text-muted-foreground">
                    Contact <a href="mailto:support@coachos.app" className="text-primary hover:underline">coachOS support</a> to get an invite code.
                  </p>
                </div>
              )}

              <Button
                type="submit"
                className="w-full mt-2"
                disabled={loading}
                data-testid="button-signin"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                    {mode === "signin" ? "Signing in..." : "Verifying & creating..."}
                  </span>
                ) : (
                  mode === "signin" ? "Sign in" : "Create account"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-sm text-muted-foreground">
          {mode === "signin" ? (
            <>New to CoachOS?{" "}
              <button onClick={switchMode} className="text-primary font-medium hover:underline">
                Create an account
              </button>
            </>
          ) : (
            <>Already have an account?{" "}
              <button onClick={switchMode} className="text-primary font-medium hover:underline">
                Sign in
              </button>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
