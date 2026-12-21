"use client";

import jsQR from "jsqr";
import { useCallback, useEffect, useRef, useState } from "react";
import type { BarPendingDrinkItem } from "@/app/api/qr/bar-pending/route";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface ValidationResponse {
  approved: boolean;
  result: string;
  stage?: "preparing" | "used" | "active";
  qr_pass_id?: string;
  label?: string;
  pickup_pin?: string | null;
  customer_name?: string | null;
  event_date?: string | null;
  entry_window?: string | null;
  used_at?: string | null;
  validated_at?: string | null;
  message: string;
}

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<{ rawValue?: string }[]>;
}

interface WindowWithBarcodeDetector extends Window {
  BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
}

interface ExtendedMediaTrackCapabilities extends MediaTrackCapabilities {
  zoom?: { min: number; max: number; step?: number };
  focusMode?: string[];
}

interface ExtendedMediaTrackConstraintSet extends MediaTrackConstraintSet {
  zoom?: number;
  focusMode?: string;
}

export function StaffQrScanner({
  mode,
  venueName,
}: {
  mode: "door" | "bar";
  venueName: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const validatingRef = useRef(false);
  const lastScannedRef = useRef<{ token: string; at: number }>({
    token: "",
    at: 0,
  });

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [validating, setValidating] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [result, setResult] = useState<ValidationResponse | null>(null);
  const [pendingDrinks, setPendingDrinks] = useState<BarPendingDrinkItem[]>([]);
  const [manualToken, setManualToken] = useState("");
  const [approvedCount, setApprovedCount] = useState(0);

  useEffect(() => {
    validatingRef.current = validating;
  }, [validating]);

  const loadPendingBarDrinks = useCallback(async () => {
    if (mode !== "bar") return;
    try {
      const res = await fetch("/api/qr/bar-pending");
      if (res.ok) {
        const data = (await res.json()) as { items?: BarPendingDrinkItem[] };
        if (data.items) {
          setPendingDrinks(data.items);
        }
      }
    } catch {
      // Silencioso en caso de baja señal momentánea
    }
  }, [mode]);

  useEffect(() => {
    if (mode !== "bar") return;
    void loadPendingBarDrinks();
  }, [mode, loadPendingBarDrinks]);

  const validateToken = useCallback(
    async (token: string) => {
      const clean = token.trim();
      if (!clean) return;

      const now = Date.now();
      if (
        lastScannedRef.current.token === clean &&
        now - lastScannedRef.current.at < 3000
      ) {
        return;
      }
      lastScannedRef.current = { token: clean, at: now };

      validatingRef.current = true;
      setValidating(true);
      try {
        const res = await fetch("/api/qr/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: clean }),
        });
        const data = (await res.json()) as ValidationResponse;
        setResult(data);

        if (data.approved && data.stage !== "preparing") {
          setApprovedCount((c) => c + 1);
        }
        if (mode === "bar") {
          void loadPendingBarDrinks();
        }
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate(data.approved ? [80] : [120, 60, 120]);
        }
      } catch {
        setResult({
          approved: false,
          result: "network_error",
          message: "Sin conexión para validar el QR contra el servidor.",
        });
      } finally {
        validatingRef.current = false;
        setValidating(false);
      }
    },
    [mode, loadPendingBarDrinks],
  );

  const validateTokenRef = useRef(validateToken);
  useEffect(() => {
    validateTokenRef.current = validateToken;
  }, [validateToken]);

  async function confirmBarDelivery(qrPassId: string) {
    setConfirmingId(qrPassId);
    try {
      const res = await fetch("/api/qr/confirm-delivery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qrPassId }),
      });
      const data = (await res.json()) as ValidationResponse;
      setResult(data);
      if (data.approved) {
        setApprovedCount((c) => c + 1);
      }
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate(data.approved ? [80] : [120, 60, 120]);
      }
      await loadPendingBarDrinks();
    } catch {
      setResult({
        approved: false,
        result: "network_error",
        message: "Error de conexión al confirmar la entrega.",
      });
    } finally {
      setConfirmingId(null);
    }
  }

  async function cancelBarDelivery(qrPassId: string) {
    setConfirmingId(qrPassId);
    try {
      const res = await fetch("/api/qr/cancel-delivery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qrPassId }),
      });
      const data = (await res.json()) as ValidationResponse;
      lastScannedRef.current = { token: "", at: 0 };
      setResult(data);
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate([50, 40, 50]);
      }
      await loadPendingBarDrinks();
    } catch {
      setResult({
        approved: false,
        result: "network_error",
        message: "Error de conexión al cancelar la entrega.",
      });
    } finally {
      setConfirmingId(null);
    }
  }

  function selectPendingDrink(item: BarPendingDrinkItem) {
    setResult({
      approved: true,
      result: "already_preparing",
      stage: "preparing",
      qr_pass_id: item.qrPassId,
      label: item.label,
      pickup_pin: item.pickupPin,
      customer_name: item.customerName,
      message: "TRAGO EN PREPARACIÓN — CONFIRMÁ LA ENTREGA AL TERMINAR",
    });
  }

  useEffect(() => {
    if (!cameraActive) return;

    let stopped = false;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let lastDecodeAt = 0;
    const prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    async function startCamera() {
      setCameraError(null);
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (stopped || !videoRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        // Fija zoom 1x y enfoque continuo estable para evitar saltos/zoom al enfocar el QR
        const [videoTrack] = stream.getVideoTracks();
        if (videoTrack && typeof videoTrack.getCapabilities === "function") {
          try {
            const caps =
              videoTrack.getCapabilities() as ExtendedMediaTrackCapabilities;
            const advanced: ExtendedMediaTrackConstraintSet = {};
            if (caps.zoom) {
              advanced.zoom = Math.min(
                Math.max(1, caps.zoom.min),
                caps.zoom.max,
              );
            }
            if (caps.focusMode?.includes("continuous")) {
              advanced.focusMode = "continuous";
            }
            if (Object.keys(advanced).length > 0) {
              await videoTrack.applyConstraints({
                advanced: [advanced as MediaTrackConstraintSet],
              });
            }
          } catch {
            // Algunos dispositivos restringen constraints avanzados
          }
        }

        videoRef.current.srcObject = stream;
        await videoRef.current.play();

        const win = window as WindowWithBarcodeDetector;
        const nativeDetector = win.BarcodeDetector
          ? new win.BarcodeDetector({ formats: ["qr_code"] })
          : null;

        const tick = async (now: number) => {
          if (stopped || !videoRef.current) return;
          const video = videoRef.current;

          if (
            video.readyState >= 2 &&
            !validatingRef.current &&
            now - lastDecodeAt >= 85
          ) {
            lastDecodeAt = now;
            if (nativeDetector) {
              try {
                const codes = await nativeDetector.detect(video);
                const raw = codes[0]?.rawValue;
                if (raw) {
                  void validateTokenRef.current(raw);
                }
              } catch {
                // Fallback silencioso
              }
            } else if (canvasRef.current && video.videoWidth > 0) {
              const canvas = canvasRef.current;
              const targetWidth = Math.min(video.videoWidth, 960);
              const scale = targetWidth / video.videoWidth;
              canvas.width = targetWidth;
              canvas.height = Math.round(video.videoHeight * scale);
              const ctx = canvas.getContext("2d", { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                const imgData = ctx.getImageData(
                  0,
                  0,
                  canvas.width,
                  canvas.height,
                );
                const decoded = jsQR(
                  imgData.data,
                  imgData.width,
                  imgData.height,
                );
                if (decoded?.data) {
                  void validateTokenRef.current(decoded.data);
                }
              }
            }
          }

          rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);
      } catch {
        setCameraError(
          "No pudimos acceder a la cámara. Verificá los permisos o ingresá el código manualmente.",
        );
        setCameraActive(false);
      }
    }

    void startCamera();

    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      document.body.style.overflow = prevBodyOverflow;
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [cameraActive]);

  const accentColor = mode === "door" ? "violet" : "orange";
  const activePreparingId =
    result?.stage === "preparing" ? result.qr_pass_id : null;
  const otherPendingDrinks = pendingDrinks.filter(
    (d) => d.qrPassId !== activePreparingId,
  );

  const resultCard = result ? (
    <GlassCard
      accent={
        !result.approved
          ? "danger"
          : result.stage === "preparing"
            ? "orange"
            : result.stage === "active"
              ? "violet"
              : "emerald"
      }
      role="status"
      className="space-y-3 bg-[#0B0A10]/90 backdrop-blur-xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusBadge
          label={
            !result.approved
              ? "RECHAZADO"
              : result.stage === "preparing"
                ? "PREPARANDO • LIBERACIÓN PENDIENTE"
                : result.stage === "active"
                  ? "ENTREGA CANCELADA • QR ACTIVO"
                  : "APROBADO"
          }
          tone={
            !result.approved
              ? "danger"
              : result.stage === "preparing"
                ? "warning"
                : result.stage === "active"
                  ? "violet"
                  : "success"
          }
        />
        <div className="flex items-center gap-2">
          {result.pickup_pin && (
            <span className="rounded-xl border border-[#FF8A3D]/50 bg-[#FF6B2B]/20 px-3 py-1 font-mono text-lg font-black tracking-[0.25em] text-[#FF8A3D]">
              PIN {result.pickup_pin}
            </span>
          )}
          <button
            type="button"
            onClick={() => setResult(null)}
            className="glass-pill cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:text-white"
          >
            Limpiar
          </button>
        </div>
      </div>

      <h2 className="text-base font-extrabold text-white">{result.message}</h2>

      {result.customer_name && (
        <p className="text-sm font-medium text-zinc-200">
          Cliente:{" "}
          <strong className="text-white">{result.customer_name}</strong>
        </p>
      )}

      {result.label && (
        <p className="text-sm font-semibold text-zinc-100">{result.label}</p>
      )}

      {result.stage === "preparing" && result.qr_pass_id && (
        <div className="flex flex-col gap-2 pt-1 sm:flex-row">
          <button
            type="button"
            disabled={confirmingId === result.qr_pass_id}
            onClick={() => void confirmBarDelivery(result.qr_pass_id!)}
            className="btn-pandapay-primary flex-1 cursor-pointer rounded-xl px-4 py-3 text-sm font-extrabold text-white disabled:opacity-60"
          >
            {confirmingId === result.qr_pass_id
              ? "Confirmando..."
              : "Confirmar entrega"}
          </button>
          <button
            type="button"
            disabled={confirmingId === result.qr_pass_id}
            onClick={() => void cancelBarDelivery(result.qr_pass_id!)}
            className="glass-pill cursor-pointer rounded-xl border border-rose-400/40 px-4 py-3 text-sm font-bold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-60"
          >
            Cancelar entrega
          </button>
        </div>
      )}

      {result.event_date && (
        <p className="text-xs text-zinc-300">
          Fecha: {result.event_date}
          {result.entry_window ? ` • Horario ${result.entry_window}` : ""}
        </p>
      )}
      {result.used_at && !result.approved && (
        <p className="text-xs text-rose-200">
          Ya validado el {new Date(result.used_at).toLocaleString("es-AR")}
        </p>
      )}
      {result.validated_at && result.approved && (
        <p className="text-xs text-emerald-200">
          Marcado como utilizado •{" "}
          {new Date(result.validated_at).toLocaleTimeString("es-AR", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })}
        </p>
      )}
    </GlassCard>
  ) : null;

  return (
    <div className="space-y-4">
      {/* Modo cámara en pantalla completa sin recorte ni re-zoom */}
      {cameraActive ? (
        <div className="fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col justify-between overflow-hidden bg-black">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="absolute inset-0 h-full w-full object-cover"
          />
          <canvas ref={canvasRef} className="hidden" />

          {/* Barra superior flotante */}
          <div className="relative z-10 flex items-center justify-between gap-2 bg-gradient-to-b from-black/80 via-black/45 to-transparent px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-6">
            <div className="space-y-0.5">
              <StatusBadge
                label={mode === "door" ? "Puerta • Solo Entradas" : "Barra • Solo Tragos"}
                tone={accentColor}
              />
              <p className="text-xs font-semibold text-zinc-200">
                {venueName} •{" "}
                <span className="font-mono text-white">
                  {approvedCount} {mode === "door" ? "ingresos" : "entregas"}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCameraActive(false)}
              className="glass-pill cursor-pointer rounded-xl border border-white/25 bg-black/60 px-4 py-2 text-xs font-bold text-white backdrop-blur-md hover:bg-black/80"
            >
              Cerrar cámara
            </button>
          </div>

          {/* Marco central de enfoque */}
          <div className="pointer-events-none relative z-10 flex flex-1 items-center justify-center px-6">
            <div
              className={`h-64 w-64 rounded-3xl border-2 sm:h-72 sm:w-72 ${
                mode === "door"
                  ? "border-[#A855F7] shadow-[0_0_40px_rgba(168,85,247,0.45)]"
                  : "border-[#FF8A3D] shadow-[0_0_40px_rgba(255,107,43,0.45)]"
              }`}
            />
          </div>

          {/* HUD inferior flotante con estado o resultado inmediato */}
          <div className="relative z-10 max-h-[48dvh] overflow-y-auto bg-gradient-to-t from-black/85 via-black/50 to-transparent px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {validating && (
              <div className="mb-2 text-center">
                <span className="glass-pill inline-block rounded-full px-4 py-1.5 text-xs font-bold text-white">
                  Validando QR...
                </span>
              </div>
            )}
            {resultCard ?? (
              <p className="text-center text-xs font-medium text-zinc-300">
                Apuntá el QR dentro del recuadro (zoom fijo 1x)
              </p>
            )}
          </div>
        </div>
      ) : (
        <GlassCard accent={accentColor} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StatusBadge
              label={mode === "door" ? "Solo Entradas" : "Solo Consumiciones"}
              tone={accentColor}
            />
            <span className="font-mono text-xs text-zinc-300">
              {approvedCount}{" "}
              {mode === "door" ? "ingresos validados" : "entregas en turno"}
            </span>
          </div>

          <div className="flex flex-col items-center justify-center space-y-3 rounded-2xl border border-white/15 bg-black/50 p-6 text-center">
            <p className="text-sm font-semibold text-white">
              Escáner de {mode === "door" ? "Puerta" : "Barra"} — {venueName}
            </p>
            <p className="text-xs text-zinc-300">
              Se abre en pantalla completa con enfoque continuo sin saltos de
              zoom.
            </p>
            <button
              type="button"
              onClick={() => setCameraActive(true)}
              className="btn-pandapay-primary cursor-pointer rounded-xl px-5 py-3 text-sm font-bold text-white"
            >
              Activar cámara QR (pantalla completa)
            </button>
          </div>

          {cameraError && (
            <p className="text-xs text-rose-300">{cameraError}</p>
          )}
        </GlassCard>
      )}

      {/* Resultado visible cuando la cámara está pausada */}
      {!cameraActive && resultCard}

      {/* Otros tragos en preparación (sin duplicar el botón Confirmar entrega) */}
      {mode === "bar" && otherPendingDrinks.length > 0 && (
        <GlassCard accent="orange" className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">
              Otros tragos en preparación ({otherPendingDrinks.length})
            </h3>
            <StatusBadge label="En espera" tone="warning" />
          </div>
          <div className="space-y-2">
            {otherPendingDrinks.map((item) => (
              <div
                key={item.qrPassId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/35 p-3"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {item.pickupPin && (
                      <span className="rounded-lg bg-[#FF6B2B]/25 px-2 py-0.5 font-mono text-xs font-black tracking-widest text-[#FF8A3D]">
                        {item.pickupPin}
                      </span>
                    )}
                    <span className="text-xs font-bold text-white">
                      {item.customerName}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300">{item.label}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => selectPendingDrink(item)}
                    className="glass-pill cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold text-[#FF8A3D] hover:bg-white/10"
                  >
                    Gestionar
                  </button>
                  <button
                    type="button"
                    disabled={confirmingId === item.qrPassId}
                    onClick={() => void cancelBarDelivery(item.qrPassId)}
                    className="glass-pill cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 disabled:opacity-60"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      {/* Respaldo manual */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void validateToken(manualToken);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={manualToken}
          onChange={(e) => setManualToken(e.target.value)}
          placeholder="Pegar código QR manual (pp1....)"
          className="flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-base text-white sm:text-sm"
        />
        <button
          type="submit"
          disabled={validating}
          className="glass-pill cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-white"
        >
          Validar
        </button>
      </form>
    </div>
  );
}
