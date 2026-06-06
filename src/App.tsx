import { useState, useEffect } from "react";
import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { InstituteProvider, useInstituteContext } from "@/context/InstituteContext";
import { ThemeProvider } from "@/context/ThemeContext";
import Layout from "@/components/layout/Layout";
import Login from "@/pages/Login";
import Onboarding from "@/pages/Onboarding";
import Dashboard from "@/pages/Dashboard";
import Students from "@/pages/Students";
import Batches from "@/pages/Batches";
import Attendance from "@/pages/Attendance";
import Fees from "@/pages/Fees";
import Parents from "@/pages/Parents";
import Notifications from "@/pages/Notifications";
import Import from "@/pages/Import";
import ParentPortal from "@/pages/ParentPortal";
import Admin from "@/pages/Admin";
import Staff from "@/pages/Staff";
import Settings from "@/pages/Settings";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
  },
});

function ProtectedRoute({ session, children }: { session: Session | null; children: React.ReactNode }) {
  if (!session) return <Redirect to="/login" />;
  return <>{children}</>;
}

function AppRoutes({ session }: { session: Session | null }) {
  const { institute, loading: instituteLoading } = useInstituteContext();

  if (session && instituteLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-muted-foreground">Loading your institute...</p>
        </div>
      </div>
    );
  }

  if (session && !institute) {
    return <Onboarding />;
  }

  return (
    <Switch>
      <Route path="/parent-portal/:token">
        <ParentPortal />
      </Route>
      <Route path="/admin">
        <Admin />
      </Route>
      <Route path="/login">
        {session ? <Redirect to="/dashboard" /> : <Login />}
      </Route>
      <Route path="/">
        <Redirect to="/dashboard" />
      </Route>
      <Route path="/dashboard">
        <ProtectedRoute session={session}>
          <Layout session={session!}><Dashboard /></Layout>
        </ProtectedRoute>
      </Route>
      <Route path="/students">
        <ProtectedRoute session={session}>
          <Layout session={session!}><Students /></Layout>
        </ProtectedRoute>
      </Route>
      <Route path="/batches">
        <ProtectedRoute session={session}>
          <Layout session={session!}><Batches /></Layout>
        </ProtectedRoute>
      </Route>
      <Route path="/attendance">
        <ProtectedRoute session={session}>
          <Layout session={session!}><Attendance /></Layout>
        </ProtectedRoute>
      </Route>
      <Route path="/fees">
        <ProtectedRoute session={session}>
          <Layout session={session!}><Fees /></Layout>
        </ProtectedRoute>
      </Route>
      <Route path="/parents">
        <ProtectedRoute session={session}>
          <Layout session={session!}><Parents /></Layout>
        </ProtectedRoute>
      </Route>
      <Route path="/notifications">
        <ProtectedRoute session={session}>
          <Layout session={session!}><Notifications /></Layout>
        </ProtectedRoute>
      </Route>
      <Route path="/import">
        <ProtectedRoute session={session}>
          <Layout session={session!}><Import /></Layout>
        </ProtectedRoute>
      </Route>
      <Route path="/staff">
        <ProtectedRoute session={session}>
          <Layout session={session!}><Staff /></Layout>
        </ProtectedRoute>
      </Route>
      <Route path="/settings">
        <ProtectedRoute session={session}>
          <Layout session={session!}><Settings /></Layout>
        </ProtectedRoute>
      </Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });
    return () => subscription.unsubscribe();
  }, []);

  if (loading) {
    return (
      <ThemeProvider>
        <div className="min-h-screen flex items-center justify-center bg-background">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-muted-foreground">Loading CoachOS...</p>
          </div>
        </div>
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          {session ? (
            <InstituteProvider session={session}>
              <AppRoutes session={session} />
            </InstituteProvider>
          ) : (
            <AppRoutes session={null} />
          )}
        </WouterRouter>
        <Toaster richColors position="top-right" />
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
