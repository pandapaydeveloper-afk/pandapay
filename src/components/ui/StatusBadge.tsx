export type VisualStatusTone =
  | "neutral"
  | "orange"
  | "violet"
  | "success"
  | "warning"
  | "danger";

interface StatusBadgeProps {
  label: string;
  tone?: VisualStatusTone;
  className?: string;
}

const TONE_MAP: Record<VisualStatusTone, string> = {
  neutral: "bg-white/10 text-zinc-200 border-white/15",
  orange: "bg-[#FF6B2B]/20 text-[#FF8A3D] border-[#FF6B2B]/40",
  violet: "bg-[#7C3AED]/25 text-[#C4B5FD] border-[#A855F7]/40",
  success: "bg-emerald-500/20 text-emerald-300 border-emerald-400/40",
  warning: "bg-amber-500/20 text-amber-200 border-amber-400/40",
  danger: "bg-rose-500/20 text-rose-200 border-rose-400/40",
};

/**
 * Etiqueta de estado de alto contraste optimizada para lectura nocturna.
 */
export function StatusBadge({
  label,
  tone = "neutral",
  className = "",
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide ${TONE_MAP[tone]} ${className}`}
    >
      {label}
    </span>
  );
}
