"use client";

import { useEffect, useRef, useState } from "react";

interface DeviceOrientationEventWithPermission {
  requestPermission?: () => Promise<"granted" | "denied">;
}

/**
 * Fondo nocturno dinámico con luces fluidas en movimiento continuo y reacción directa
 * al giroscopio del teléfono (o puntero en escritorio) en múltiples planos de profundidad.
 */
export function DynamicNightBackdrop() {
  const [shift, setShift] = useState({ x: 0, y: 0 });
  const gyroRequestedRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const onOrientation = (event: DeviceOrientationEvent) => {
      if (event.gamma === null || event.beta === null) return;
      const gamma = Math.max(-40, Math.min(40, event.gamma));
      const beta = Math.max(-40, Math.min(40, event.beta - 35));
      setShift({
        x: (gamma / 40) * 65,
        y: (beta / 40) * 55,
      });
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const nx = (event.clientX / window.innerWidth - 0.5) * 2;
      const ny = (event.clientY / window.innerHeight - 0.5) * 2;
      setShift({
        x: nx * 36,
        y: ny * 28,
      });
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
      {/* Plano 1: luz naranja cálida (desplazamiento positivo) */}
      <div
        className="absolute inset-0 transition-transform duration-300 ease-out"
        style={{
          transform: `translate3d(${shift.x * 0.85}px, ${shift.y * 0.85}px, 0)`,
        }}
      >
        <div className="animate-night-orb-a absolute -top-28 -left-24 h-[31rem] w-[31rem] rounded-full bg-[#FF6B2B]/30 blur-[115px]" />
        <div className="animate-night-orb-a absolute top-1/3 left-1/2 h-[22rem] w-[22rem] -translate-x-1/2 rounded-full bg-[#F9D43A]/12 blur-[105px]" />
      </div>

      {/* Plano 2: luz violeta profunda (paralaje inverso para sensación 3D fluida) */}
      <div
        className="absolute inset-0 transition-transform duration-300 ease-out"
        style={{
          transform: `translate3d(${-shift.x * 1.1}px, ${-shift.y * 0.95}px, 0)`,
        }}
      >
        <div className="animate-night-orb-b absolute top-1/5 -right-28 h-[35rem] w-[35rem] rounded-full bg-[#7C3AED]/34 blur-[125px]" />
      </div>

      {/* Plano 3: aura lila inferior */}
      <div
        className="absolute inset-0 transition-transform duration-300 ease-out"
        style={{
          transform: `translate3d(${shift.x * 0.55}px, ${-shift.y * 0.65}px, 0)`,
        }}
      >
        <div className="animate-night-orb-c absolute -bottom-32 left-1/4 h-[29rem] w-[29rem] rounded-full bg-[#A855F7]/26 blur-[115px]" />
      </div>

      {/* Halo central sutil tras la ficha */}
      <div
        className="absolute inset-0 transition-transform duration-300 ease-out"
        style={{
          transform: `translate3d(${shift.x * 0.3}px, ${shift.y * 0.3}px, 0)`,
          background:
            "radial-gradient(circle at 50% 34%, rgba(255,138,61,0.13), rgba(124,58,237,0.10) 40%, transparent 68%)",
        }}
      />
    </div>
  );
}
