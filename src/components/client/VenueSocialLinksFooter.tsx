"use client";

import type { ReactNode } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import {
  VENUE_SOCIAL_LABELS,
  sanitizeHttpUrl,
} from "@/modules/venues/contracts";
import type { VenueSocialLinks } from "@/types/domain";

type SocialPlatform = keyof VenueSocialLinks;

const PLATFORM_STYLES: Record<
  SocialPlatform,
  { badgeClass: string; icon: ReactNode }
> = {
  instagram: {
    badgeClass:
      "bg-gradient-to-tr from-[#F58529]/25 via-[#DD2A7B]/25 to-[#8134AF]/30 text-[#F472B6] border-[#DD2A7B]/40",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden="true">
        <rect
          x="3"
          y="3"
          width="18"
          height="18"
          rx="5"
          stroke="currentColor"
          strokeWidth="2"
        />
        <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="2" />
        <circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" />
      </svg>
    ),
  },
  tiktok: {
    badgeClass: "bg-[#25F4EE]/15 text-[#25F4EE] border-[#FE2C55]/40",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
        <path d="M16.6 5.82s.51.5 0 0A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6a2.6 2.6 0 0 1 3.41-2.46V9.66a5.7 5.7 0 0 0-6.51 5.64 5.7 5.7 0 0 0 5.7 5.7c3.15 0 5.7-2.55 5.7-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.26-1.48Z" />
      </svg>
    ),
  },
  facebook: {
    badgeClass: "bg-[#1877F2]/20 text-[#60A5FA] border-[#1877F2]/40",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
        <path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.87.24-1.46 1.5-1.46h1.6V4.45c-.28-.04-1.23-.12-2.34-.12-2.31 0-3.9 1.41-3.9 4v2.17H7.8v3h2.56V21h3.14Z" />
      </svg>
    ),
  },
  whatsapp: {
    badgeClass: "bg-[#25D366]/20 text-[#4ADE80] border-[#25D366]/40",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
        <path d="M12.04 2a9.94 9.94 0 0 0-8.48 15.16L2.4 21.6l4.57-1.13A9.95 9.95 0 1 0 12.04 2Zm5.78 14.07c-.24.68-1.4 1.3-1.95 1.38-.5.07-1.13.1-1.82-.12-.42-.14-.97-.32-1.67-.62-2.94-1.27-4.86-4.24-5.01-4.44-.15-.2-1.2-1.6-1.2-3.05 0-1.45.76-2.16 1.03-2.46.27-.3.59-.37.79-.37h.57c.18 0 .43-.07.67.51.24.59.83 2.04.9 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.3.76 1.25 1.63 2.02 1.12 1 2.06 1.31 2.36 1.46.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.72.81 2.01.96.3.15.49.22.56.34.07.12.07.7-.17 1.38Z" />
      </svg>
    ),
  },
  website: {
    badgeClass: "bg-[#7C3AED]/20 text-[#C4B5FD] border-[#A855F7]/40",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden="true">
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
        <path
          d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"
          stroke="currentColor"
          strokeWidth="1.75"
        />
      </svg>
    ),
  },
};

export function VenueSocialLinksFooter({
  socialLinks,
}: {
  socialLinks?: VenueSocialLinks | null;
}) {
  const entries = (Object.keys(VENUE_SOCIAL_LABELS) as SocialPlatform[])
    .map((key) => {
      const href = sanitizeHttpUrl(socialLinks?.[key]);
      return href ? { key, label: VENUE_SOCIAL_LABELS[key], href } : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (entries.length === 0) return null;

  return (
    <GlassCard className="space-y-3">
      <h2 className="text-xs font-bold uppercase tracking-wide text-zinc-300">
        Redes sociales
      </h2>
      <div className="flex flex-wrap gap-2.5">
        {entries.map((item) => {
          const style = PLATFORM_STYLES[item.key];
          return (
            <a
              key={item.key}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-pill inline-flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-semibold text-white transition hover:border-white/30 hover:bg-white/10"
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-xl border ${style.badgeClass}`}
              >
                {style.icon}
              </span>
              <span>{item.label}</span>
            </a>
          );
        })}
      </div>
    </GlassCard>
  );
}
