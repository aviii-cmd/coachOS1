import { Link, useLocation } from "wouter";
import type { Session } from "@supabase/supabase-js";
import {
  LayoutDashboard, Users, BookOpen, CalendarCheck,
  IndianRupee, Heart, Bell, LogOut, Upload, Sun, Moon,
  UserCog, Settings
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/context/ThemeContext";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useInstituteContext } from "@/context/InstituteContext";
import { CoachOSIcon } from "@/components/ui/CoachOSIcon";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/students", label: "Students", icon: Users },
  { href: "/batches", label: "Batches", icon: BookOpen },
  { href: "/attendance", label: "Attendance", icon: CalendarCheck },
  { href: "/fees", label: "Fees", icon: IndianRupee },
  { href: "/parents", label: "Parents", icon: Heart },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/import", label: "Import", icon: Upload },
];

interface SidebarProps {
  session: Session;
}

export default function Sidebar({ session }: SidebarProps) {
  const [location] = useLocation();
  const { theme, toggle } = useTheme();
  const { institute, isOwner } = useInstituteContext();

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) toast.error("Failed to log out");
  };

  return (
    <aside className="hidden lg:flex flex-col w-60 h-full bg-sidebar fixed top-0 left-0 z-30">
      <div className="flex items-center gap-2.5 px-5 py-5 border-b border-sidebar-border">
        <CoachOSIcon className="w-8 h-8 text-sidebar-primary flex-shrink-0" />
        <div className="min-w-0 flex-1">
          <span className="text-sidebar-foreground font-semibold text-base tracking-tight block truncate">
            {institute?.name ?? "coachOS"}
          </span>
          {institute?.name && (
            <span className="text-sidebar-foreground/40 text-xs">coachOS</span>
          )}
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {navItems.map(({ href, label, icon: Icon }) => {
          const isActive = location === href || location.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150",
                isActive
                  ? "bg-sidebar-primary text-sidebar-primary-foreground"
                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
              )}
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              {label}
            </Link>
          );
        })}

        {isOwner && (
          <>
            <div className="my-2 border-t border-sidebar-border" />
            <Link
              href="/staff"
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150",
                location === "/staff"
                  ? "bg-sidebar-primary text-sidebar-primary-foreground"
                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
              )}
            >
              <UserCog className="w-4 h-4 flex-shrink-0" />
              Staff
            </Link>
          </>
        )}

        <Link
          href="/settings"
          className={cn(
            "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150",
            location === "/settings"
              ? "bg-sidebar-primary text-sidebar-primary-foreground"
              : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
          )}
        >
          <Settings className="w-4 h-4 flex-shrink-0" />
          Settings
        </Link>
      </nav>

      <div className="px-4 py-4 border-t border-sidebar-border space-y-2">
        <div className="flex items-center gap-3 px-1">
          <div className="w-7 h-7 rounded-full bg-sidebar-primary/20 flex items-center justify-center flex-shrink-0">
            <span className="text-xs font-semibold text-sidebar-primary">
              {(session.user.email?.[0] ?? "A").toUpperCase()}
            </span>
          </div>
          <span className="text-xs text-sidebar-foreground/60 truncate flex-1 min-w-0">
            {session.user.email}
          </span>
          <button
            onClick={toggle}
            className="p-1.5 rounded-md text-sidebar-foreground/50 hover:bg-sidebar-accent hover:text-sidebar-foreground transition-colors flex-shrink-0"
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-destructive transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Log out
        </button>
      </div>
    </aside>
  );
}
