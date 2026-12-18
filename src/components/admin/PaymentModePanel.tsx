"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  PAYMENT_MODE_EXPLANATIONS,
  evaluatePaymentModeChangeRequest,
} from "@/modules/payments/modalities";
import type {
  PaymentMode,
  VenuePaymentModeRequest,
  VenuePaymentSettings,
} from "@/types/domain";

interface PaymentModePanelProps {
  venueId: string;
  isOwner: boolean;
  settings: VenuePaymentSettings;
  recentRequests: VenuePaymentModeRequest[];
}

export function PaymentModePanel({
  venueId,
  isOwner,
  settings,
  recentRequests,
}: PaymentModePanelProps) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const pendingRequest = recentRequests.find((r) => r.status === "pending");

  const visibleModes = (["split", "centralized"] as PaymentMode[]).filter(
    (mode) =>
      mode === "split" ? settings.split_enabled : settings.centralized_enabled,
  );

  async function submitModeChange(requestedMode: PaymentMode) {
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/payment-mode-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ venueId, requestedMode, reason }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo enviar la solicitud.");
        return;
      }
      setFeedback(
        "Solicitud enviada. La modalidad actual continuará activa hasta que el Superadministrador apruebe el cambio.",
      );
      setReason("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-sm text-rose-200"
        >
          {errorMsg}
        </div>
      )}
      {feedback && (
        <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-sm text-emerald-200">
          {feedback}
        </div>
      )}

      {pendingRequest && (
        <GlassCard accent="orange" className="space-y-1">
          <StatusBadge
            label="Solicitud de cambio pendiente de aprobación"
            tone="warning"
          />
          <p className="text-sm text-zinc-200">
            Solicitaste cambiar de{" "}
            <strong className="text-white">
              {pendingRequest.previous_mode}
            </strong>{" "}
            a{" "}
            <strong className="text-[#FF8A3D]">
              {pendingRequest.requested_mode}
            </strong>
            . Mientras tanto, sigue operando la modalidad anterior.
          </p>
        </GlassCard>
      )}

      {visibleModes.length === 0 ? (
        <GlassCard accent="danger">
          <p className="text-sm text-zinc-200">
            Este boliche no tiene modalidades habilitadas por el
            Superadministrador todavía. Contactá al equipo comercial por
            WhatsApp.
          </p>
        </GlassCard>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {visibleModes.map((mode) => {
            const info = PAYMENT_MODE_EXPLANATIONS[mode];
            const isActive = settings.active_mode === mode;
            const evalResult = evaluatePaymentModeChangeRequest(
              settings,
              mode,
              Boolean(pendingRequest),
            );

            return (
              <GlassCard
                key={mode}
                accent={isActive ? (mode === "split" ? "violet" : "orange") : "none"}
                className="flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-white">
                      {info.title}
                    </h2>
                    <div className="flex gap-2">
                      {isActive && (
                        <StatusBadge label="Activa ahora" tone="success" />
                      )}
                      <StatusBadge
                        label={
                          mode === "split"
                            ? `Comisión PandaPay: ${(settings.split_commission_bps / 100).toFixed(2)} %`
                            : "0 % PandaPay"
                        }
                        tone={mode === "split" ? "violet" : "orange"}
                      />
                    </div>
                  </div>

                  <dl className="space-y-2.5 text-xs text-zinc-300 sm:text-sm">
                    <div>
                      <dt className="font-semibold text-white">Cómo funciona</dt>
                      <dd>{info.howItWorks}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-white">
                        Dónde ingresa el dinero
                      </dt>
                      <dd>{info.whereMoneyEnters}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-white">
                        Cómo se distribuyen los fondos
                      </dt>
                      <dd>{info.howFundsDistribute}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-white">
                        Qué cargos se descuentan
                      </dt>
                      <dd>{info.whatChargesApply}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-white">
                        Cómo recibe el boliche su dinero
                      </dt>
                      <dd>{info.howVenueReceivesMoney}</dd>
                    </div>
                  </dl>
                </div>

                {isOwner && mode === "split" && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-xs">
                    <span className="text-zinc-300">
                      Estado Split Consent:{" "}
                      <strong className="text-white">
                        {settings.mp_split_consent_status === "active"
                          ? `Vinculado (${settings.mp_collector_id})`
                          : settings.mp_split_consent_status}
                      </strong>
                    </span>
                    <a
                      href={`/api/admin/mercadopago/connect?venueId=${venueId}`}
                      className="glass-pill rounded-lg px-3 py-1.5 font-semibold text-[#C4B5FD] hover:bg-white/10"
                    >
                      {settings.mp_split_consent_status === "active"
                        ? "Re-vincular Mercado Pago"
                        : "Vincular Mercado Pago (Split Consent)"}
                    </a>
                  </div>
                )}

                {isOwner && !isActive && (
                  <div className="space-y-2 border-t border-white/10 pt-3">
                    <input
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Motivo opcional para el Superadministrador"
                      className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
                    />
                    <button
                      type="button"
                      disabled={busy || !evalResult.allowed}
                      onClick={() => submitModeChange(mode)}
                      className="btn-pandapay-primary w-full cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Solicitar cambio a {info.title}
                    </button>
                  </div>
                )}
              </GlassCard>
            );
          })}
        </div>
      )}

      {/* Historial de solicitudes del boliche */}
      {recentRequests.length > 0 && (
        <GlassCard className="space-y-3">
          <h2 className="text-base font-bold text-white">
            Historial de Solicitudes de Modalidad
          </h2>
          <div className="space-y-2 text-xs">
            {recentRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2"
              >
                <span className="text-zinc-200">
                  {req.previous_mode} → <strong>{req.requested_mode}</strong>
                  {req.review_note ? ` • Nota: ${req.review_note}` : ""}
                </span>
                <StatusBadge
                  label={req.status}
                  tone={
                    req.status === "approved"
                      ? "success"
                      : req.status === "rejected"
                        ? "danger"
                        : "warning"
                  }
                />
              </div>
            ))}
          </div>
        </GlassCard>
      )}
    </div>
  );
}
