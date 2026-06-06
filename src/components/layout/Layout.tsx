import type { Session } from "@supabase/supabase-js";
import Sidebar from "./Sidebar";
import BottomNav from "./BottomNav";

interface LayoutProps {
  session: Session;
  children: React.ReactNode;
}

export default function Layout({ session, children }: LayoutProps) {
  return (
    <div className="min-h-screen bg-background flex">
      <Sidebar session={session} />
      <main className="flex-1 lg:ml-60 min-w-0">
        <div className="p-4 pb-24 sm:p-6 lg:pb-6 max-w-7xl mx-auto">
          {children}
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
