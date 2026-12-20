"use client";

import { useEffect, useRef } from "react";

interface DeviceOrientationEventWithPermission {
  requestPermission?: () => Promise<"granted" | "denied">;
}

/**
 * Fondo nocturno dinámico con luces fluidas en movimiento continuo y reacción directa
 * al giroscopio del teléfono (o puntero en escritorio) sin re-renders de React ni filtros blur pesados.
 */
export function DynamicNightBackdrop() {
  const layer1Ref = useRef<HTMLDivElement | null>(null);
  const layer2Ref = useRef<HTMLDivElement | null>(null);
  const layer3Ref = useRef<HTMLDivElement | null>(null);
  const haloRef = useRef<HTMLDivElement | null>(null);
  const gyroRequestedRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let targetX = 0;
    let targetY = 0;
    let rafId = 0;

    const flushTransform = () => {
      rafId = 0;
      if (layer1Ref.current) {
        layer1Ref.current.style.transform = `translate3d(${(targetX * 0.85).toFixed(1)}px, ${(targetY * 0.85).toFixed(1)}px, 0)`;
      }
      if (layer2Ref.current) {
        layer2Ref.current.style.transform = `translate3d(${(-targetX * 1.1).toFixed(1)}px, ${(-targetY * 0.95).toFixed(1)}px, 0)`;
      }
      if (layer3Ref.current) {
        layer3Ref.current.style.transform = `translate3d(${(targetX * 0.55).toFixed(1)}px, ${(-targetY * 0.65).toFixed(1)}px, 0)`;
      }
      if (haloRef.current) {
        haloRef.current.style.transform = `translate3d(${(targetX * 0.3).toFixed(1)}px, ${(targetY * 0.3).toFixed(1)}px, 0)`;
      }
    };

    const scheduleFlush = (x: number, y: number) => {
      targetX = x;
      targetY = y;
      if (!rafId) {
        rafId = window.requestAnimationFrame(flushTransform);
      }
    };

    const onOrientation = (event: DeviceOrientationEvent) => {
      if (event.gamma === null || event.beta === null) return;
      const gamma = Math.max(-40, Math.min(40, event.gamma));
      const beta = Math.max(-40, Math.min(40, event.beta - 35));
      scheduleFlush((gamma / 40) * 65, (beta / 40) * 55);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const nx = (event.clientX / window.innerWidth - 0.5) * 2;
      const ny = (event.clientY / window.innerHeight - 0.5) * 2;
      scheduleFlush(nx * 36, ny * 28);
    };

    const devOrient = window.DeviceOrientationEvent as
      | (typeof DeviceOrientationEvent & DeviceOrientationEventWithPermission)
      | undefined;

    const attachIosGyroOnFirstTouch = async () => {
      if (gyroRequestedRef.current) return;
      gyroRequestedRef.current = true;
      if (devOrient && typeof devOrient.requestPermission === "function") {
        try {
          const res = await devOrient.requestPermission();
          if (res === "granted") {
            window.addEventListener("deviceorientation", onOrientation, true);
          }
        } catch {
          // Silencioso si el dispositivo bloquea sensores
        }
      }
    };

    if (devOrient && typeof devOrient.requestPermission !== "function") {
      window.addEventListener("deviceorientation", onOrientation, true);
    } else if (devOrient && typeof devOrient.requestPermission === "function") {
      window.addEventListener("pointerdown", attachIosGyroOnFirstTouch, {
        once: true,
        passive: true,
      });
    }

    window.addEventListener("pointermove", onPointerMove, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("deviceorientation", onOrientation, true);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", attachIosGyroOnFirstTouch);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#0B0A10]"
    >
      {/* Plano 1: luz naranja cálida (radial-gradient GPU sin filter: blur) */}
      <div
        ref={layer1Ref}
        className="absolute inset-0 transition-transform duration-300 ease-out will-change-transform"
      >
        <div
          className="animate-night-orb-a absolute -top-36 -left-32 h-[38rem] w-[38rem] rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(255,107,43,0.28) 0%, rgba(255,107,43,0.08) 42%, transparent 70%)",
          }}
        />
        <div
          className="animate-night-orb-a absolute top-1/3 left-1/2 h-[28rem] w-[28rem] -translate-x-1/2 rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(249,212,58,0.12) 0%, rgba(249,212,58,0.03) 45%, transparent 70%)",
          }}
        />
      </div>

      {/* Plano 2: luz violeta profunda (paralaje inverso para sensación 3D fluida) */}
      <div
        ref={layer2Ref}
        className="absolute inset-0 transition-transform duration-300 ease-out will-change-transform"
      >
        <div
          className="animate-night-orb-b absolute top-1/5 -right-36 h-[42rem] w-[42rem] rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(124,58,237,0.32) 0%, rgba(124,58,237,0.09) 45%, transparent 72%)",
          }}
        />
      </div>

      {/* Plano 3: aura lila inferior */}
      <div
        ref={layer3Ref}
        className="absolute inset-0 transition-transform duration-300 ease-out will-change-transform"
      >
        <div
          className="animate-night-orb-c absolute -bottom-36 left-1/4 h-[36rem] w-[36rem] rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(168,85,247,0.24) 0%, rgba(168,85,247,0.06) 45%, transparent 70%)",
          }}
        />
      </div>

      {/* Halo central sutil tras la ficha */}
      <div
        ref={haloRef}
        className="absolute inset-0 transition-transform duration-300 ease-out will-change-transform"
        style={{
          background:
            "radial-gradient(circle at 50% 34%, rgba(255,138,61,0.13), rgba(124,58,237,0.10) 40%, transparent 68%)",
        }}
      />
    </div>
  );
}
