import { cn } from "@/lib/utils";

// Ícone de rosto do Orbe (visor com dois olhos sorrindo), como no Nav.dc.html.
export function OrbeLogoIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 40"
      fill="none"
      aria-hidden="true"
      className={cn("h-[26px] w-10 text-text", className)}
    >
      <rect x="3" y="3" width="58" height="34" rx="17" stroke="currentColor" strokeWidth="5" />
      <path
        d="M19 23a5 5 0 0 1 10 0M35 23a5 5 0 0 1 10 0"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}
