"use client";

import {
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
  useRef,
} from "react";

interface InteractiveTiltCardProps {
  children: ReactNode;
  className?: string;
  glowColor?: string;
  maxTilt?: number;
}

/**
 * Tarjeta 3D Liquid Glass reactiva al cursor con inclinación suave y foco radial dinámico.
 * Usa manipulación directa de CSS custom properties / transform para mantener 60fps sin re-renders.
 */
export function InteractiveTiltCard({
  children,
  className = "",
  glowColor = "rgba(255, 107, 43, 0.24)",
  maxTilt = 8,
}: InteractiveTiltCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const spotlightRef = useRef<HTMLDivElement | null>(null);

  function handlePointerMove(e: MouseEvent<HTMLDivElement>) {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;

    const rotateY = (px - 0.5) * 2 * maxTilt;
    const rotateX = (0.5 - py) * 2 * maxTilt;

    el.style.transform = `perspective(950px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-4px) scale(1.015)`;
    if (spotlightRef.current) {
      spotlightRef.current.style.opacity = "1";
      spotlightRef.current.style.background = `radial-gradient(360px circle at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, ${glowColor}, transparent 68%)`;
    }
  }

  function handlePointerLeave() {
    const el = cardRef.current;
    if (el) {
      el.style.transform =
        "perspective(950px) rotateX(0deg) rotateY(0deg) translateY(0px) scale(1)";
    }
    if (spotlightRef.current) {
      spotlightRef.current.style.opacity = "0";
    }
  }

  return (
    <div
      ref={cardRef}
      onMouseMove={handlePointerMove}
      onMouseLeave={handlePointerLeave}
      className={`group relative overflow-hidden rounded-3xl border border-white/12 bg-gradient-to-br from-white/[0.08] via-[#12101B]/80 to-[#0B0A10]/90 backdrop-blur-xl transition-transform duration-300 ease-out will-change-transform hover:border-white/25 ${className}`}
    >
      {/* Brillo radial que persigue al puntero */}
      <div
        ref={spotlightRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300"
      />
      {/* Borde superior luminoso */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent opacity-40 transition-opacity duration-300 group-hover:opacity-100"
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

interface MagneticLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  children: ReactNode;
  strength?: number;
}

/**
 * Botón/enlace magnético que sigue sutilmente al puntero al pasar el mouse.
 */
export function MagneticLink({
  children,
  className = "",
  strength = 10,
  ...rest
}: MagneticLinkProps) {
  const linkRef = useRef<HTMLAnchorElement | null>(null);

  function handleMouseMove(e: MouseEvent<HTMLAnchorElement>) {
    const el = linkRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = ((e.clientX - rect.left) / rect.width - 0.5) * 2 * strength;
    const dy = ((e.clientY - rect.top) / rect.height - 0.5) * 2 * strength;
    el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(1.03)`;
  }

  function handleMouseLeave() {
    const el = linkRef.current;
    if (el) {
      el.style.transform = "translate3d(0px, 0px, 0) scale(1)";
    }
  }

  return (
    <a
      ref={linkRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`transition-transform duration-200 ease-out will-change-transform ${className}`}
      {...rest}
    >
      {children}
    </a>
  );
}
