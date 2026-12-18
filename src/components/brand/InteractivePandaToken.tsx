"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

interface DeviceOrientationEventWithPermission {
  requestPermission?: () => Promise<"granted" | "denied">;
}

const BEAR_MASK_STYLE = {
  maskImage: "url('/brand/ficha-panda.png')",
  WebkitMaskImage: "url('/brand/ficha-panda.png')",
  maskSize: "contain",
  WebkitMaskSize: "contain",
  maskRepeat: "no-repeat",
  WebkitMaskRepeat: "no-repeat",
  maskPosition: "center",
  WebkitMaskPosition: "center",
} as const;

/**
 * Ficha central interactiva de PandaPay con la silueta exacta del oso con anteojos en relieve.
 * - Reacciona al giroscopio del teléfono (DeviceOrientationEvent) inclinando el relieve y moviendo el brillo.
 * - Permite girarla con el dedo (arrastre táctil) o toque, disparando una onda de luz naranja/violeta.
 */
export function InteractivePandaToken() {
  const [spinY, setSpinY] = useState(0);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [spinBurstKey, setSpinBurstKey] = useState(0);
  const [gyroAsked, setGyroAsked] = useState(false);

  const dragStartRef = useRef<{ x: number; startSpin: number; moved: boolean }>({
    x: 0,
    startSpin: 0,
    moved: false,
  });

  const handleOrientation = useCallback((event: DeviceOrientationEvent) => {
    if (event.gamma === null || event.beta === null) return;
    const gamma = Math.max(-35, Math.min(35, event.gamma));
    const beta = Math.max(-35, Math.min(35, event.beta - 35));
    setTilt({
      x: -(beta / 35) * 14,
      y: (gamma / 35) * 16,
    });
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const devOrient = window.DeviceOrientationEvent as
      | (typeof DeviceOrientationEvent & DeviceOrientationEventWithPermission)
      | undefined;

    if (!devOrient || typeof devOrient.requestPermission === "function") {
      return;
    }

    window.addEventListener("deviceorientation", handleOrientation, true);
    return () => {
      window.removeEventListener("deviceorientation", handleOrientation, true);
    };
  }, [handleOrientation]);

  async function maybeEnableIosGyro() {
    if (gyroAsked || typeof window === "undefined") return;
    setGyroAsked(true);

    const devOrient = window.DeviceOrientationEvent as
      | (typeof DeviceOrientationEvent & DeviceOrientationEventWithPermission)
      | undefined;

    if (devOrient && typeof devOrient.requestPermission === "function") {
      try {
        const perm = await devOrient.requestPermission();
        if (perm === "granted") {
          window.addEventListener("deviceorientation", handleOrientation, true);
        }
      } catch {
        // Ignorar si el usuario o navegador deniega el permiso de sensores
      }
    }
  }

  function triggerSpinBurst() {
    setSpinBurstKey((k) => k + 1);
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    void maybeEnableIosGyro();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      startSpin: spinY,
      moved: false,
    };
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = (e.clientY - rect.top) / rect.height - 0.5;

    if (isDragging) {
      const dx = e.clientX - dragStartRef.current.x;
      if (Math.abs(dx) > 6) {
        dragStartRef.current.moved = true;
      }
      setSpinY(dragStartRef.current.startSpin + dx * 1.4);
      setTilt({ x: -relY * 15, y: relX * 15 });
    } else {
      setTilt({ x: -relY * 11, y: relX * 11 });
    }
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDragging) return;
    setIsDragging(false);

    const dx = e.clientX - dragStartRef.current.x;
    if (!dragStartRef.current.moved) {
      setSpinY((prev) => Math.round(prev / 360) * 360 + 360);
      triggerSpinBurst();
      return;
    }

    const direction = dx >= 0 ? 1 : -1;
    const extraSpins = Math.abs(dx) > 70 ? 360 * direction : 180 * direction;
    const target = Math.round((spinY + extraSpins) / 180) * 180;
    setSpinY(target);
    triggerSpinBurst();
  }

  function onPointerLeave() {
    if (!isDragging) {
      setTilt({ x: 0, y: 0 });
    }
  }

  const sheenShiftX = 50 + tilt.y * 2.4;
  const sheenShiftY = 24 - tilt.x * 2.4;

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      <div
        role="button"
        tabIndex={0}
        aria-label="Ficha interactiva de PandaPay. Arrastrá con el dedo o tocá para girar."
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setSpinY((prev) => prev + 360);
            triggerSpinBurst();
          }
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerLeave}
        className="relative flex h-52 w-52 cursor-grab touch-none items-center justify-center active:cursor-grabbing sm:h-60 sm:w-60"
        style={{ perspective: "1100px" }}
      >
        {/* Onda de luz al girar con el dedo o tocar */}
        {spinBurstKey > 0 && (
          <span
            key={spinBurstKey}
            aria-hidden="true"
            className="animate-token-pulse pointer-events-none absolute inset-2 rounded-full border-2 border-[#FF8A3D]/85 shadow-[0_0_55px_rgba(168,85,247,0.85)]"
          />
        )}

        {/* Aura nocturna naranja/violeta integrada con el fondo dinámico */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 rounded-full bg-gradient-to-tr from-[#FF6B2B]/45 via-[#A855F7]/35 to-[#F9D43A]/25 blur-2xl"
        />

        {/* Cuerpo 3D troquelado con forma exacta del oso y grosor físico */}
        <div
          className="relative h-full w-full"
          style={{
            transformStyle: "preserve-3d",
            transform: `rotateX(${tilt.x}deg) rotateY(${spinY + tilt.y}deg)`,
            transition: isDragging
              ? "none"
              : "transform 850ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          {/* Capas intermedias de grosor/canto 3D siguiendo la silueta del oso */}
          {[-2, -4, -6, -8].map((zOffset, idx) => (
            <div
              key={zOffset}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                ...BEAR_MASK_STYLE,
                transform: `translateZ(${zOffset}px)`,
                background:
                  idx % 2 === 0
                    ? "linear-gradient(155deg, #D95A1E 0%, #5B21B6 100%)"
                    : "linear-gradient(155deg, #9A3412 0%, #3B0764 100%)",
              }}
            />
          ))}

          {/* Cara frontal en relieve del oso con anteojos */}
          <div
            className="absolute inset-0 flex items-center justify-center"
            style={{
              backfaceVisibility: "hidden",
              transform: "translateZ(4px)",
              filter:
                "drop-shadow(0 6px 10px rgba(0,0,0,0.65)) drop-shadow(0 20px 30px rgba(0,0,0,0.85)) drop-shadow(0 0 26px rgba(255,107,43,0.42)) drop-shadow(0 0 38px rgba(124,58,237,0.34))",
            }}
          >
            <div className="relative h-full w-full">
              <Image
                src="/brand/ficha-panda.png"
                alt="Ficha PandaPay en relieve"
                fill
                priority
                sizes="(max-width: 640px) 208px, 240px"
                className="pointer-events-none object-contain contrast-[1.06] saturate-[1.05]"
              />
              {/* Reflejo especular líquido recortado a la silueta exacta del oso */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  ...BEAR_MASK_STYLE,
                  background: `radial-gradient(circle at ${sheenShiftX}% ${sheenShiftY}%, rgba(255,255,255,0.48) 0%, rgba(255,255,255,0.12) 26%, transparent 58%)`,
                }}
              />
            </div>
          </div>

          {/* Cara trasera troquelada con la misma silueta del oso en Liquid Glass nocturno */}
          <div
            className="absolute inset-0 flex items-center justify-center"
            style={{
              backfaceVisibility: "hidden",
              transform: "translateZ(-9px) rotateY(180deg)",
              filter:
                "drop-shadow(0 18px 28px rgba(0,0,0,0.85)) drop-shadow(0 0 28px rgba(168,85,247,0.45))",
            }}
          >
            <div
              className="relative flex h-full w-full flex-col items-center justify-center px-6 text-center"
              style={{
                ...BEAR_MASK_STYLE,
                background:
                  "radial-gradient(circle at 35% 28%, #7C3AED 0%, #24143D 52%, #12101B 100%)",
                boxShadow:
                  "inset 0 4px 12px rgba(255,255,255,0.22), inset 0 -8px 18px rgba(0,0,0,0.8)",
              }}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background: `radial-gradient(circle at ${100 - sheenShiftX}% ${sheenShiftY}%, rgba(255,138,61,0.36) 0%, transparent 55%)`,
                }}
              />
              <span className="relative z-10 text-xs font-extrabold tracking-tight text-white sm:text-sm">
                Panda<span className="text-[#FF8A3D]">Pay</span>
              </span>
              <span className="relative z-10 mt-1.5 text-[11px] leading-tight font-bold text-[#FF8A3D] sm:text-xs">
                Olvidate de las colas
              </span>
              <span className="relative z-10 mt-1 text-[10px] font-medium text-zinc-200 sm:text-[11px]">
                Entradas y barra QR
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Palabra PandaPay en tamaño pequeño debajo de la ficha */}
      <p className="text-xs font-bold tracking-[0.28em] text-white/85 uppercase">
        PandaPay
      </p>
    </div>
  );
}
