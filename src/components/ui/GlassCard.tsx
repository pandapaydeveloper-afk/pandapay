import type { HTMLAttributes, ReactNode } from "react";

interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  className?: string;
  accent?: "none" | "orange" | "violet" | "emerald" | "danger";
}

const ACCENT_CLASSES: Record<NonNullable<GlassCardProps["accent"]>, string> = {
  none: "",
  orange: "ring-1 ring-[#FF6B2B]/35 shadow-[0_12px_36px_-14px_rgba(255,107,43,0.35)]",
  violet: "ring-1 ring-[#7C3AED]/40 shadow-[0_12px_36px_-14px_rgba(124,58,237,0.4)]",
  emerald: "ring-1 ring-emerald-400/40 shadow-[0_12px_36px_-14px_rgba(16,185,129,0.35)]",
  danger: "ring-1 ring-rose-500/40 shadow-[0_12px_36px_-14px_rgba(244,63,94,0.35)]",
};

/**
 * Tarjeta base Liquid Glass nocturna con efecto de vidrio esmerilado y borde especular.
 */
export function GlassCard({
  children,
  className = "",
  accent = "none",
  ...rest
}: GlassCardProps) {
  return (
    <div
      {...rest}
      className={`glass-card rounded-2xl p-5 transition-colors ${ACCENT_CLASSES[accent]} ${className}`}
    >
      {children}
    </div>
  );
}
