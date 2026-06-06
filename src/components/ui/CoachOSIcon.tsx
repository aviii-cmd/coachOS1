import { cn } from "@/lib/utils";

interface CoachOSIconProps {
  className?: string;
}

export function CoachOSIcon({ className }: CoachOSIconProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("inline-block", className)}
      aria-label="coachOS icon"
    >
      {/* Outer octagonal C frame */}
      <path
        d="M20 4H44L60 20V44L44 60H20L4 44V20L20 4Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      {/* Inner C cutout gap (right side open) */}
      <path
        d="M44 16H24L14 26V38L24 48H44"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {/* Horizontal notch lines on left arm */}
      <line x1="4" y1="26" x2="14" y2="26" stroke="currentColor" strokeWidth="4" strokeLinecap="round"/>
      <line x1="4" y1="38" x2="14" y2="38" stroke="currentColor" strokeWidth="4" strokeLinecap="round"/>
      {/* Center circle / lens */}
      <circle cx="32" cy="32" r="6" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="3"/>
      <circle cx="32" cy="32" r="2.5" fill="currentColor"/>
    </svg>
  );
}

interface CoachOSLogoProps {
  className?: string;
  iconClassName?: string;
  textClassName?: string;
  showText?: boolean;
}

export function CoachOSLogo({
  className,
  iconClassName,
  textClassName,
  showText = true,
}: CoachOSLogoProps) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <CoachOSIcon className={cn("w-8 h-8", iconClassName)} />
      {showText && (
        <span className={cn("font-bold tracking-tight", textClassName)}>
          coach<span className="font-extrabold">OS</span>
        </span>
      )}
    </div>
  );
}
