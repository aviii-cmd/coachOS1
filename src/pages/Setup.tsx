import { useState } from "react";
import { CheckCircle2, XCircle, Loader2, Database } from "lucide-react";
import { CoachOSLogo } from "@/components/ui/CoachOSIcon";
import { Button } from "@/components/ui/button";

const SUPABASE_URL = (() => {
  let u = (import.meta.env.VITE_SUPABASE_URL || "").trim();
  if (u && !u.startsWith("http")) u = `https://${u}.supabase.co`;
  return u;
})();

const SERVICE_KEY = (import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY || "").trim();

const STATEMENTS = [
  {
    name: "batches",
    sql: `create table if not exists public.batches (
      id uuid primary key default gen_random_uuid(),
      name text not null,
      subject text not null default '',
      schedule text not null default '',
      teacher_name text,
      monthly_fee numeric(10,2) not null default 0,
      created_at timestamptz not null default now()
    )`,
  },
  {
    name: "parents",
    sql: `create table if not exists public.parents (
      id uuid primary key default gen_random_uuid(),
      name text not null,
      phone text not null,
      email text,
      whatsapp_opt_in boolean not null default true,
      created_at timestamptz not null default now()
    )`,
  },
  {
    name: "students",
    sql: `create table if not exists public.students (
      id uuid primary key default gen_random_uuid(),
      name text not null,
      phone text,
      email text,
      batch_id uuid references public.batches(id) on delete set null,
      parent_id uuid references public.parents(id) on delete set null,
      fee_plan text not null default 'monthly',
      enrolled_at date not null default current_date,
      is_active boolean not null default true,
      created_at timestamptz not null default now()
    )`,
  },
  {
    name: "attendance",
    sql: `create table if not exists public.attendance (
      id uuid primary key default gen_random_uuid(),
      student_id uuid not null references public.students(id) on delete cascade,
      batch_id uuid not null references public.batches(id) on delete cascade,
      date date not null,
      status text not null check (status in ('present','absent','late')),
      created_at timestamptz not null default now(),
      unique (student_id, date)
    )`,
  },
  {
    name: "fees",
    sql: `create table if not exists public.fees (
      id uuid primary key default gen_random_uuid(),
      student_id uuid not null references public.students(id) on delete cascade,
      month date not null,
      amount_due numeric(10,2) not null default 0,
      amount_paid numeric(10,2) not null default 0,
      paid_at date,
      payment_mode text check (payment_mode in ('cash','upi','bank','other')),
      is_overdue boolean not null default false,
      notes text,
      created_at timestamptz not null default now(),
      unique (student_id, month)
    )`,
  },
  {
    name: "notifications_log",
    sql: `create table if not exists public.notifications_log (
      id uuid primary key default gen_random_uuid(),
      student_id uuid references public.students(id) on delete set null,
      parent_id uuid references public.parents(id) on delete set null,
      type text,
      channel text,
      message_body text,
      sent_at timestamptz not null default now(),
      status text not null default 'sent'
    )`,
  },
  {
    name: "RLS policies",
    sql: `
      alter table public.batches enable row level security;
      alter table public.parents enable row level security;
      alter table public.students enable row level security;
      alter table public.attendance enable row level security;
      alter table public.fees enable row level security;
      alter table public.notifications_log enable row level security;
      do $$ begin
        if not exists (select 1 from pg_policies where tablename='batches' and policyname='authenticated full access') then
          create policy "authenticated full access" on public.batches for all to authenticated using (true) with check (true);
        end if;
        if not exists (select 1 from pg_policies where tablename='parents' and policyname='authenticated full access') then
          create policy "authenticated full access" on public.parents for all to authenticated using (true) with check (true);
        end if;
        if not exists (select 1 from pg_policies where tablename='students' and policyname='authenticated full access') then
          create policy "authenticated full access" on public.students for all to authenticated using (true) with check (true);
        end if;
        if not exists (select 1 from pg_policies where tablename='attendance' and policyname='authenticated full access') then
          create policy "authenticated full access" on public.attendance for all to authenticated using (true) with check (true);
        end if;
        if not exists (select 1 from pg_policies where tablename='fees' and policyname='authenticated full access') then
          create policy "authenticated full access" on public.fees for all to authenticated using (true) with check (true);
        end if;
        if not exists (select 1 from pg_policies where tablename='notifications_log' and policyname='authenticated full access') then
          create policy "authenticated full access" on public.notifications_log for all to authenticated using (true) with check (true);
        end if;
      end $$;
    `,
  },
];

type StepStatus = "pending" | "running" | "done" | "error";

interface Step {
  name: string;
  status: StepStatus;
  error?: string;
}

async function runSQL(sql: string): Promise<{ ok: boolean; error?: string }> {
  if (!SERVICE_KEY) {
    return { ok: false, error: "VITE_SUPABASE_SERVICE_ROLE_KEY is not set in environment" };
  }
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/`, {
      method: "HEAD",
    });
    void res;
  } catch { /* ignore */ }

  // Use Supabase's pg/query endpoint (available on all projects)
  const res = await fetch(`${SUPABASE_URL}/pg/query`, {
    method: "POST",
    headers: {
      "apikey": SERVICE_KEY,
      "Authorization": `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query: sql }),
  });

  if (res.ok) return { ok: true };
  const body = await res.text();
  // Try alternative endpoint
  const res2 = await fetch(`${SUPABASE_URL}/rest/v1/rpc/exec_sql`, {
    method: "POST",
    headers: {
      "apikey": SERVICE_KEY,
      "Authorization": `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ sql }),
  });
  if (res2.ok) return { ok: true };

  return { ok: false, error: body.slice(0, 200) };
}

export default function Setup() {
  const [steps, setSteps] = useState<Step[]>(
    STATEMENTS.map((s) => ({ name: s.name, status: "pending" }))
  );
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);

  const allDone = steps.every((s) => s.status === "done");
  const hasError = steps.some((s) => s.status === "error");

  const updateStep = (i: number, patch: Partial<Step>) =>
    setSteps((prev) => prev.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));

  const handleSetup = async () => {
    setRunning(true);
    for (let i = 0; i < STATEMENTS.length; i++) {
      updateStep(i, { status: "running" });
      const { ok, error } = await runSQL(STATEMENTS[i].sql);
      updateStep(i, { status: ok ? "done" : "error", error });
      if (!ok) break;
    }
    setRunning(false);
    setDone(true);
  };

  const noServiceKey = !SERVICE_KEY;

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center mb-1">
            <CoachOSLogo iconClassName="w-14 h-14 text-primary" textClassName="text-2xl text-foreground" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">Setup</h1>
          <p className="text-sm text-muted-foreground">
            First-time database setup — creates all required tables in your Supabase project.
          </p>
        </div>

        {noServiceKey && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            <p className="font-medium">Missing service role key</p>
            <p className="mt-1 text-xs">Add <code>VITE_SUPABASE_SERVICE_ROLE_KEY</code> to your Replit Secrets (Settings → API → service_role key in Supabase).</p>
          </div>
        )}

        <div className="rounded-xl border border-card-border bg-card shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-muted/30">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-muted-foreground" />
              <p className="text-sm font-semibold">Tables to create</p>
            </div>
          </div>
          <div className="divide-y divide-border">
            {steps.map((step) => (
              <div key={step.name} className="flex items-center justify-between px-4 py-3">
                <span className="text-sm font-medium text-foreground">{step.name}</span>
                <div className="flex-shrink-0">
                  {step.status === "pending" && <span className="w-5 h-5 rounded-full border-2 border-border inline-block" />}
                  {step.status === "running" && <Loader2 className="w-5 h-5 text-primary animate-spin" />}
                  {step.status === "done" && <CheckCircle2 className="w-5 h-5 text-green-500" />}
                  {step.status === "error" && (
                    <div className="flex items-center gap-1.5">
                      <XCircle className="w-5 h-5 text-red-500" />
                      {step.error && <span className="text-xs text-red-500 max-w-[160px] truncate">{step.error}</span>}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {hasError && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 space-y-2">
            <p className="font-medium">Setup failed</p>
            <p className="text-xs">The service role key can't run DDL via REST API — you'll need to run the SQL manually.</p>
            <a href="/supabase_schema.sql" download className="inline-block mt-1 text-xs underline font-medium">Download SQL file</a>
            <p className="text-xs mt-1">Go to Supabase → SQL Editor → New Query → paste and Run.</p>
          </div>
        )}

        {allDone && !hasError && (
          <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-center">
            <CheckCircle2 className="w-8 h-8 text-green-500 mx-auto mb-2" />
            <p className="font-semibold text-green-800">Database is ready!</p>
            <p className="text-xs text-green-700 mt-1">All tables created. You can now use CoachOS.</p>
            <a href="/dashboard" className="mt-3 inline-block px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm font-medium">
              Go to Dashboard →
            </a>
          </div>
        )}

        {!done && (
          <Button
            className="w-full"
            onClick={handleSetup}
            disabled={running || noServiceKey}
          >
            {running ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Setting up...</> : "Run Setup"}
          </Button>
        )}
      </div>
    </div>
  );
}
