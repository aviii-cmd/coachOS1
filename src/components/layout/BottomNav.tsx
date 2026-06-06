import { Link, useLocation } from "wouter";
import { useState } from "react";
import {
  LayoutDashboard, Users, CalendarCheck, IndianRupee,
  MoreHorizontal, BookOpen, Heart, Bell, Upload, X, UserCog, Settings
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useInstituteContext } from "@/context/InstituteContext";

const primaryItems = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/students", label: "Students", icon: Users },
  { href: "/attendance", label: "Attendance", icon: CalendarCheck },
  { href: "/fees", label: "Fees", icon: IndianRupee },
];

const baseMoreItems = [
  { href: "/batches", label: "Batches", icon: BookOpen },
  { href: "/parents", label: "Parents", icon: Heart },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/import", label: "Import", icon: Upload },
  { href: "/settings", label: "Settings", icon: Settings },
];

const staffItem = { href: "/staff", label: "Staff", icon: UserCog };

export default function BottomNav() {
  const [location] = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const { isOwner } = useInstituteContext();

  const moreItems = isOwner ? [...baseMoreItems, staffItem] : baseMoreItems;
  const isMoreActive = moreItems.some((i) => location === i.href || location.startsWith(i.href + "/"));

  return (
    <>
      {moreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/40 backdrop-blur-sm"
          onClick={() => setMoreOpen(false)}
        />
      )}

      <div
        className={cn(
          "lg:hidden fixed bottom-16 left-0 right-0 z-50 bg-card border-t border-card-border shadow-xl rounded-t-2xl transition-transform duration-200",
          moreOpen ? "translate-y-0" : "translate-y-full"
        )}
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-border">
          <p className="text-sm font-semibold text-foreground">More</p>
          <button onClick={() => setMoreOpen(false)} className="p-1 rounded-lg hover:bg-muted">
            <X className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>
        <div className={cn("grid gap-1 p-4", moreItems.length <= 4 ? "grid-cols-4" : "grid-cols-4 sm:grid-cols-5")}>
          {moreItems.map(({ href, label, icon: Icon }) => {
            const isActive = location === href || location.startsWith(href + "/");
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setMoreOpen(false)}
                className={cn(
                  "flex flex-col items-center gap-1.5 py-3 rounded-xl transition-colors",
                  isActive ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon className="w-5 h-5" />
                <span className="text-xs font-medium">{label}</span>
              </Link>
            );
          })}
        </div>
      </div>

      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-card/95 backdrop-blur border-t border-card-border safe-area-bottom">
        <div className="flex items-stretch h-16">
          {primaryItems.map(({ href, label, icon: Icon }) => {
            const isActive = location === href || location.startsWith(href + "/");
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex-1 flex flex-col items-center justify-center gap-1 transition-colors",
                  isActive ? "text-primary" : "text-muted-foreground"
                )}
              >
                <div className={cn(
                  "w-8 h-5 rounded-full flex items-center justify-center transition-all",
                  isActive ? "bg-primary/15" : ""
                )}>
                  <Icon className={cn("w-5 h-5 transition-all", isActive ? "scale-110" : "")} />
                </div>
                <span className={cn("text-[10px] font-medium leading-none", isActive ? "text-primary" : "text-muted-foreground")}>
                  {label}
                </span>
              </Link>
            );
          })}
          <button
            onClick={() => setMoreOpen((o) => !o)}
            className={cn(
              "flex-1 flex flex-col items-center justify-center gap-1 transition-colors",
              isMoreActive || moreOpen ? "text-primary" : "text-muted-foreground"
            )}
          >
            <div className={cn(
              "w-8 h-5 rounded-full flex items-center justify-center transition-all",
              (isMoreActive || moreOpen) ? "bg-primary/15" : ""
            )}>
              <MoreHorizontal className={cn("w-5 h-5", (isMoreActive || moreOpen) ? "scale-110" : "")} />
            </div>
            <span className={cn("text-[10px] font-medium leading-none", (isMoreActive || moreOpen) ? "text-primary" : "text-muted-foreground")}>
              More
            </span>
          </button>
        </div>
      </nav>
    </>
  );
}
