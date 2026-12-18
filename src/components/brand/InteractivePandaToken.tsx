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

// 16 láminas sólidas paso 1 px para cuerpo macizo sin huecos al rotar 90°
const EXTRUSION_SLICES = Array.from({ length: 16 }, (_, idx) => -idx);

/**
 * Ficha central maciza de PandaPay con cuerpo 3D sólido, bordes definidos y efecto de vidrio denso.
 * - Rotación continua leve en reposo para invitar intuitivamente a girarla.
 * - Frente: diseño original en relieve del oso con anteojos.
 * - Dorso: únicamente la frase "Tu trago, tu entrada, tu noche" sobre una silueta sutil de oso.
 * - Debajo (por fuera): "PandaPay".
 */
export function InteractivePandaToken() {
  const [isDragging, setIsDragging] = useState(false);
  const [spinBurstKey, setSpinBurstKey] = useState(0);
  const [gyroAsked, setGyroAsked] = useState(false);

  const bodyRef = useRef<HTMLDivElement | null>(null);
  const frontSheenRef = useRef<HTMLDivElement | null>(null);
  const backSheenRef = useRef<HTMLDivElement | null>(null);

  const spinYRef = useRef(0);
  const targetSpinYRef = useRef<number | null>(null);
  const isDraggingRef = useRef(false);
  const targetTiltRef = useRef({ x: 0, y: 0 });
  const currentTiltRef = useRef({ x: 0, y: 0 });
  const idleResumeAtRef = useRef(0);
  const reducedMotionRef = useRef(false);

  const dragStartRef = useRef<{ x: number; startSpin: number; moved: boolean }>({
    x: 0,
    startSpin: 0,
    moved: false,
  });

  const handleOrientation = useCallback((event: DeviceOrientationEvent) => {
    if (event.gamma === null || event.beta === null) return;
    const gamma = Math.max(-35, Math.min(35, event.gamma));
    const beta = Math.max(-35, Math.min(35, event.beta - 35));
    targetTiltRef.current = {
      x: -(beta / 35) * 14,
      y: (gamma / 35) * 16,
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = motionQuery.matches;
    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    motionQuery.addEventListener?.("change", onMotionChange);

    let rafId = 0;
    let lastTime = performance.now();

    const applyVisualTransform = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const tiltAlpha = 1 - Math.exp(-10 * dt);
      currentTiltRef.current.x +=
        (targetTiltRef.current.x - currentTiltRef.current.x) * tiltAlpha;
      currentTiltRef.current.y +=
        (targetTiltRef.current.y - currentTiltRef.current.y) * tiltAlpha;

      if (!isDraggingRef.current) {
        if (targetSpinYRef.current !== null) {
          const diff = targetSpinYRef.current - spinYRef.current;
          if (Math.abs(diff) < 0.25) {
            spinYRef.current = targetSpinYRef.current;
            targetSpinYRef.current = null;
            idleResumeAtRef.current = now + 450;
          } else {
            spinYRef.current += diff * (1 - Math.exp(-7.5 * dt));
          }
        } else if (!reducedMotionRef.current && now >= idleResumeAtRef.current) {
          // Giro continuo suave (~22°/s) para sugerir interacción 3D de forma intuitiva
          spinYRef.current += 22 * dt;
        }
      }

      const floatX =
        isDraggingRef.current || reducedMotionRef.current
          ? 0
          : Math.sin(now * 0.0014) * 4.5;
      const renderX = currentTiltRef.current.x + floatX;
      const renderY = spinYRef.current + currentTiltRef.current.y;

      if (bodyRef.current) {
        bodyRef.current.style.transform = `rotateX(${renderX.toFixed(2)}deg) rotateY(${renderY.toFixed(2)}deg)`;
      }

      const sheenShiftX = 50 + currentTiltRef.current.y * 2.4;
      const sheenShiftY = 24 - renderX * 2.2;
      const glassSweepPos = ((renderY % 360) + 360) % 360;
      const glassBandPercent = 18 + (glassSweepPos / 360) * 64;

      if (frontSheenRef.current) {
        frontSheenRef.current.style.background = `radial-gradient(circle at ${sheenShiftX.toFixed(1)}% ${sheenShiftY.toFixed(1)}%, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.10) 26%, transparent 56%), linear-gradient(118deg, transparent ${(glassBandPercent - 16).toFixed(1)}%, rgba(255,255,255,0.28) ${glassBandPercent.toFixed(1)}%, rgba(168,85,247,0.14) ${(glassBandPercent + 6).toFixed(1)}%, transparent ${(glassBandPercent + 18).toFixed(1)}%)`;
      }

      if (backSheenRef.current) {
        backSheenRef.current.style.background = `radial-gradient(circle at ${(100 - sheenShiftX).toFixed(1)}% ${sheenShiftY.toFixed(1)}%, rgba(255,138,61,0.34) 0%, transparent 55%), linear-gradient(122deg, transparent ${(glassBandPercent - 14).toFixed(1)}%, rgba(255,255,255,0.22) ${glassBandPercent.toFixed(1)}%, transparent ${(glassBandPercent + 16).toFixed(1)}%)`;
      }

      rafId = window.requestAnimationFrame(applyVisualTransform);
    };

    rafId = window.requestAnimationFrame(applyVisualTransform);

    return () => {
      window.cancelAnimationFrame(rafId);
      motionQuery.removeEventListener?.("change", onMotionChange);
    };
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
        // Silencioso si se deniega permiso de sensores
      }
    }
  }

  function triggerSpinBurst() {
    setSpinBurstKey((k) => k + 1);
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    void maybeEnableIosGyro();
    e.currentTarget.setPointerCapture(e.pointerId);
    isDraggingRef.current = true;
    targetSpinYRef.current = null;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      startSpin: spinYRef.current,
      moved: false,
    };
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = (e.clientY - rect.top) / rect.height - 0.5;

    if (isDraggingRef.current) {
      const dx = e.clientX - dragStartRef.current.x;
      if (Math.abs(dx) > 6) {
        dragStartRef.current.moved = true;
      }
      spinYRef.current = dragStartRef.current.startSpin + dx * 1.4;
      targetTiltRef.current = { x: -relY * 15, y: relX * 15 };
    } else {
      targetTiltRef.current = { x: -relY * 11, y: relX * 11 };
    }
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDragging(false);

    const dx = e.clientX - dragStartRef.current.x;
    if (!dragStartRef.current.moved) {
      targetSpinYRef.current = Math.round(spinYRef.current / 360) * 360 + 360;
      triggerSpinBurst();
      return;
    }

    const direction = dx >= 0 ? 1 : -1;
    const extraSpins = Math.abs(dx) > 70 ? 360 * direction : 180 * direction;
    targetSpinYRef.current =
      Math.round((spinYRef.current + extraSpins) / 180) * 180;
    triggerSpinBurst();
  }

  function onPointerCancel() {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDragging(false);
    idleResumeAtRef.current = performance.now() + 300;
  }

  function onPointerLeave() {
    if (!isDraggingRef.current) {
      targetTiltRef.current = { x: 0, y: 0 };
    }
  }

  return (
    <div className="flex flex-col items-center gap-3.5 select-none">
      <div
        role="button"
        tabIndex={0}
        aria-label="Ficha interactiva de PandaPay. Arrastrá con el dedo o tocá para girar."
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            targetSpinYRef.current =
              (targetSpinYRef.current ?? spinYRef.current) + 360;
            triggerSpinBurst();
          }
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onPointerLeave={onPointerLeave}
        className={`relative flex h-52 w-52 touch-none items-center justify-center sm:h-60 sm:w-60 ${
          isDragging ? "cursor-grabbing" : "cursor-grab"
        }`}
        style={{ perspective: "1050px" }}
      >
        {/* Onda de luz al girar */}
        {spinBurstKey > 0 && (
          <span
            key={spinBurstKey}
            aria-hidden="true"
            className="animate-token-pulse pointer-events-none absolute inset-2 rounded-full border-2 border-[#FF8A3D]/85 shadow-[0_0_55px_rgba(168,85,247,0.85)]"
          />
        )}

        {/* Sombra profunda de base + aura ambiental */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 rounded-full bg-gradient-to-tr from-[#FF6B2B]/45 via-[#A855F7]/35 to-[#F9D43A]/25 blur-2xl"
        />

        {/* Cuerpo macizo 3D troquelado */}
        <div
          ref={bodyRef}
          className="relative h-full w-full will-change-transform"
          style={{
            transformStyle: "preserve-3d",
            transform: "rotateX(0deg) rotateY(0deg)",
          }}
        >
          {/* Extrusión sólida continua (16 láminas de 1 px sin huecos al rotar) */}
          {EXTRUSION_SLICES.map((z, idx) => (
            <div
              key={z}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                ...BEAR_MASK_STYLE,
                transform: `translateZ(${z}px) scale(${1.012})`,
                background:
                  idx < 4
                    ? "linear-gradient(155deg, #FF8A3D 0%, #B44B16 48%, #5B21B6 100%)"
                    : idx < 11
                      ? "linear-gradient(155deg, #9A3412 0%, #3B1868 55%, #1E1035 100%)"
                      : "linear-gradient(155deg, #6D28D9 0%, #24143D 60%, #0F0B1A 100%)",
              }}
            />
          ))}

          {/* Cara frontal maciza (mantiene el diseño original intacto + vidrio denso al rotar) */}
          <div
            className="absolute inset-0 flex items-center justify-center"
            style={{
              backfaceVisibility: "hidden",
              transform: "translateZ(1px)",
              filter:
                "drop-shadow(0 12px 18px rgba(0,0,0,0.75)) drop-shadow(0 24px 36px rgba(0,0,0,0.85)) drop-shadow(0 0 24px rgba(255,107,43,0.40))",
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
              {/* Efecto de vidrio denso y refracción especular que barre al rotar */}
              <div
                ref={frontSheenRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  ...BEAR_MASK_STYLE,
                  background:
                    "radial-gradient(circle at 50% 24%, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.10) 26%, transparent 56%), linear-gradient(118deg, transparent 2%, rgba(255,255,255,0.28) 18%, rgba(168,85,247,0.14) 24%, transparent 36%)",
                }}
              />
            </div>
          </div>

          {/* Dorso macizo en vidrio oscuro denso: únicamente frase + silueta sutil de oso (sin "PandaPay") */}
          <div
            className="absolute inset-0 flex items-center justify-center"
            style={{
              backfaceVisibility: "hidden",
              transform: "translateZ(-16px) rotateY(180deg)",
              filter:
                "drop-shadow(0 16px 26px rgba(0,0,0,0.88)) drop-shadow(0 0 28px rgba(168,85,247,0.45))",
            }}
          >
            <div
              className="relative flex h-full w-full items-center justify-center px-6 text-center"
              style={{
                ...BEAR_MASK_STYLE,
                background:
                  "radial-gradient(circle at 32% 24%, #4C1D95 0%, #1C1333 48%, #0B0A10 100%)",
                boxShadow:
                  "inset 0 6px 14px rgba(255,255,255,0.28), inset 0 -10px 22px rgba(0,0,0,0.9)",
              }}
            >
              {/* Silueta sutil de oso como marca de agua en el dorso */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-4 opacity-20 mix-blend-screen grayscale contrast-150"
              >
                <Image
                  src="/brand/ficha-panda.png"
                  alt=""
                  fill
                  sizes="192px"
                  className="object-contain"
                />
              </div>

              {/* Reflejo de vidrio denso en el dorso al rotar */}
              <div
                ref={backSheenRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "radial-gradient(circle at 50% 24%, rgba(255,138,61,0.34) 0%, transparent 55%), linear-gradient(122deg, transparent 4%, rgba(255,255,255,0.22) 18%, transparent 34%)",
                }}
              />

              {/* Únicamente la frase solicitada */}
              <p className="relative z-10 text-xs leading-snug font-extrabold tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] sm:text-sm">
                Tu trago, tu entrada,{" "}
                <span className="text-[#FF8A3D]">tu noche</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Debajo de la ficha (por fuera): únicamente PandaPay */}
      <p className="text-2xl font-black tracking-[0.22em] uppercase drop-shadow-[0_4px_18px_rgba(168,85,247,0.35)] sm:text-[1.75rem]">
        <span className="text-white">Panda</span>
        <span className="text-[#FF8A3D] drop-shadow-[0_0_16px_rgba(255,107,43,0.55)]">
          Pay
        </span>
      </p>
    </div>
  );
}
