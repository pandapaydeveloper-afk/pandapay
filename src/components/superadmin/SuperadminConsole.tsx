"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AuditLogList,
  type AuditLogItem,
} from "@/components/shared/AuditLogList";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type {
  GlobalSettings,
  PaymentMode,
  Venue,
  VenuePaymentModeRequest,
  VenuePaymentSettings,
} from "@/types/domain";

export interface SuperadminVenueRow {
  venue: Venue;
  paymentSettings: VenuePaymentSettings | null;
  ownerEmails: string[];
}

export interface SuperadminModeRequestRow extends VenuePaymentModeRequest {
  venue_name: string;
  venue_code: string;
}

export type SuperadminAuditRow = AuditLogItem;

interface Props {
  venues: SuperadminVenueRow[];
  modeRequests: SuperadminModeRequestRow[];
  globalSettings: GlobalSettings;
  recentAudits: SuperadminAuditRow[];
}

export function SuperadminConsole({
  venues,
  modeRequests,
  globalSettings,
  recentAudits,
}: Props) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Alta de boliche
  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newCity, setNewCity] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");

  // Config global
  const [whatsappNumber, setWhatsappNumber] = useState(
    globalSettings.commercial_whatsapp_number ?? "",
  );
  const [defaultBps, setDefaultBps] = useState(
    String(globalSettings.default_split_commission_bps),
  );

  // Estado editable por boliche para comisiones y edición rápida
  const [bpsByVenue, setBpsByVenue] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      venues.map((v) => [
        v.venue.id,
        String(v.paymentSettings?.split_commission_bps ?? 0),
      ]),
    ),
  );
  const [editingVenueId, setEditingVenueId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    city: string;
    address: string;
    description: string;
  }>({ name: "", city: "", address: "", description: "" });

  function startEditVenue(venue: Venue) {
    clearAlerts();
    if (editingVenueId === venue.id) {
      setEditingVenueId(null);
      return;
    }
    setEditingVenueId(venue.id);
    setEditDraft({
      name: venue.name,
      city: venue.city ?? "",
      address: venue.address ?? "",
      description: venue.description ?? "",
    });
  }

  async function saveVenueEdit(e: React.FormEvent, venueId: string) {
    e.preventDefault();
    clearAlerts();
    setBusyId(`edit-${venueId}`);
    try {
      const res = await fetch(`/api/superadmin/venues/${venueId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editDraft),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo actualizar el boliche.");
        return;
      }
      setFeedback("Datos del boliche actualizados.");
      setEditingVenueId(null);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  function clearAlerts() {
    setFeedback(null);
    setErrorMsg(null);
  }

  async function enterVenueAdmin(
    venueId: string,
    nextPath: "/admin" | "/admin/finanzas",
  ) {
    clearAlerts();
    setBusyId(`enter-${venueId}`);
    try {
      const res = await fetch("/api/superadmin/enter-venue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ venueId }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(
          data.error ?? "No se pudo ingresar al panel del boliche.",
        );
        return;
      }
      window.location.assign(nextPath);
    } catch {
      setErrorMsg("Error de conexión al abrir el panel del boliche.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateVenue(e: React.FormEvent) {
    e.preventDefault();
    clearAlerts();
    setBusyId("create-venue");
    try {
      const res = await fetch("/api/superadmin/venues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          venueCode: newCode,
          city: newCity,
          address: newAddress,
          ownerEmail: ownerEmail || undefined,
          ownerFullName: ownerName || undefined,
          ownerPassword: ownerPassword || undefined,
        }),
      });
      const data = (await res.json()) as { error?: string; warning?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo crear el boliche.");
        return;
      }
      setFeedback(
        data.warning ?? "Boliche creado y configuración financiera inicializada.",
      );
      setNewName("");
      setNewCode("");
      setNewCity("");
      setNewAddress("");
      setOwnerEmail("");
      setOwnerName("");
      setOwnerPassword("");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveGlobalSettings(e: React.FormEvent) {
    e.preventDefault();
    clearAlerts();
    setBusyId("global-settings");
    try {
      const res = await fetch("/api/superadmin/global-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          commercialWhatsappNumber: whatsappNumber.trim() || null,
          defaultSplitCommissionBps: Number(defaultBps),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo actualizar global_settings.");
        return;
      }
      setFeedback("Configuración global actualizada.");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function toggleVenueStatus(venue: Venue) {
    clearAlerts();
    setBusyId(`status-${venue.id}`);
    try {
      const nextStatus = venue.status === "active" ? "suspended" : "active";
      const res = await fetch(`/api/superadmin/venues/${venue.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        setErrorMsg(d.error ?? "Error actualizando estado.");
        return;
      }
      setFeedback(
        `Boliche ${venue.name} actualizado a ${nextStatus === "active" ? "activo" : "suspendido"}.`,
      );
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function updateVenuePayment(
    venueId: string,
    payload: {
      splitEnabled?: boolean;
      centralizedEnabled?: boolean;
      splitCommissionBps?: number;
      activeMode?: PaymentMode;
    },
  ) {
    clearAlerts();
    setBusyId(`pay-${venueId}`);
    try {
      const res = await fetch(
        `/api/superadmin/venues/${venueId}/payment-settings`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const d = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(d.error ?? "No se pudo guardar configuración financiera.");
        return;
      }
      setFeedback("Configuración financiera y auditoría actualizadas.");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function resolveModeRequest(
    requestId: string,
    decision: "approved" | "rejected",
  ) {
    clearAlerts();
    setBusyId(`req-${requestId}`);
    try {
      const res = await fetch(`/api/superadmin/mode-requests/${requestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(d.error ?? "No se pudo resolver la solicitud.");
        return;
      }
      setFeedback(
        decision === "approved"
          ? "Cambio de modalidad aprobado y activado."
          : "Solicitud rechazada y registrada en auditoría.",
      );
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  const pendingRequests = modeRequests.filter((r) => r.status === "pending");

  return (
    <div className="space-y-6">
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

      {/* Solicitudes pendientes de cambio de modalidad */}
      <GlassCard accent="violet" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-white">
              Solicitudes de Cambio de Modalidad
            </h2>
            <p className="text-xs text-zinc-300">
              Ningún boliche cambia de modalidad sin aprobación del
              Superadministrador.
            </p>
          </div>
          <StatusBadge
            label={`${pendingRequests.length} pendientes`}
            tone={pendingRequests.length > 0 ? "warning" : "success"}
          />
        </div>

        {pendingRequests.length === 0 ? (
          <p className="text-xs text-zinc-400">
            No hay solicitudes pendientes en este momento.
          </p>
        ) : (
          <div className="space-y-3">
            {pendingRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5"
              >
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-white">
                    {req.venue_name}{" "}
                    <span className="font-mono text-xs text-zinc-400">
                      ({req.venue_code})
                    </span>
                  </p>
                  <p className="text-xs text-zinc-300">
                    De{" "}
                    <strong className="text-white">{req.previous_mode}</strong>{" "}
                    →{" "}
                    <strong className="text-[#FF8A3D]">
                      {req.requested_mode}
                    </strong>
                    {req.reason ? ` • Motivo: ${req.reason}` : ""}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busyId === `req-${req.id}`}
                    onClick={() => resolveModeRequest(req.id, "approved")}
                    className="cursor-pointer rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
                  >
                    Aprobar
                  </button>
                  <button
                    type="button"
                    disabled={busyId === `req-${req.id}`}
                    onClick={() => resolveModeRequest(req.id, "rejected")}
                    className="cursor-pointer rounded-xl border border-rose-400/40 bg-rose-500/20 px-3.5 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/30"
                  >
                    Rechazar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>

      {/* Configuración global + Crear Boliche */}
      <div className="grid gap-5 lg:grid-cols-2">
        <GlassCard className="space-y-4">
          <h2 className="text-lg font-bold text-white">
            Configuración Global de PandaPay
          </h2>
          <form onSubmit={handleSaveGlobalSettings} className="space-y-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-300">
                WhatsApp comercial (8 a 15 dígitos sin +, ej: 5491155551234)
              </label>
              <input
                type="text"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="Sin configurar"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2 font-mono text-sm text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-300">
                Comisión Split sugerida por defecto (bps: 500 = 5.00 %)
              </label>
              <input
                type="number"
                min={0}
                max={5000}
                value={defaultBps}
                onChange={(e) => setDefaultBps(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2 font-mono text-sm text-white"
              />
            </div>

            <button
              type="submit"
              disabled={busyId === "global-settings"}
              className="btn-pandapay-primary cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-white"
            >
              Guardar configuración global
            </button>
          </form>
        </GlassCard>

        <GlassCard accent="orange" className="space-y-4">
          <h2 className="text-lg font-bold text-white">
            Dar de Alta Nuevo Boliche
          </h2>
          <form onSubmit={handleCreateVenue} className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nombre (ej: Club Neon)"
                className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
              />
              <input
                type="text"
                required
                value={newCode}
                onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                placeholder="Código (ej: NEON01)"
                className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm uppercase text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={newCity}
                onChange={(e) => setNewCity(e.target.value)}
                placeholder="Ciudad"
                className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
              />
              <input
                type="text"
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                placeholder="Dirección"
                className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
              />
            </div>
            <p className="pt-1 text-[11px] font-semibold text-zinc-300">
              Dueño inicial (opcional):
            </p>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="email"
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                placeholder="Email dueño"
                className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Nombre dueño"
                className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
              />
              <input
                type="password"
                value={ownerPassword}
                onChange={(e) => setOwnerPassword(e.target.value)}
                placeholder="Clave inicial (8+)"
                className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
              />
            </div>
            <button
              type="submit"
              disabled={busyId === "create-venue"}
              className="btn-pandapay-primary w-full cursor-pointer rounded-xl px-4 py-2 text-sm font-semibold text-white"
            >
              Crear boliche y asignar dueño
            </button>
          </form>
        </GlassCard>
      </div>

      {/* Boliches, Modalidades y Comisiones */}
      <GlassCard className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">
            Establecimientos, Modalidades y Comisiones Split
          </h2>
          <StatusBadge label={`${venues.length} boliches`} tone="neutral" />
        </div>

        <div className="space-y-3">
          {venues.map(({ venue, paymentSettings, ownerEmails }) => {
            const bps = bpsByVenue[venue.id] ?? "0";
            return (
              <div
                key={venue.id}
                className="space-y-3 rounded-xl border border-white/10 bg-white/5 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-white">
                        {venue.name}
                      </h3>
                      <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-xs text-[#FF8A3D]">
                        {venue.venue_code}
                      </span>
                      <StatusBadge
                        label={venue.status === "active" ? "Activo" : "Suspendido"}
                        tone={venue.status === "active" ? "success" : "danger"}
                      />
                    </div>
                    <p className="text-xs text-zinc-400">
                      Dueños:{" "}
                      {ownerEmails.length > 0
                        ? ownerEmails.join(", ")
                        : "Sin dueño asignado"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === `enter-${venue.id}`}
                      onClick={() => void enterVenueAdmin(venue.id, "/admin")}
                      className="btn-pandapay-primary cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60"
                    >
                      {busyId === `enter-${venue.id}`
                        ? "Entrando..."
                        : "Entrar como Dueño"}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === `enter-${venue.id}`}
                      onClick={() =>
                        void enterVenueAdmin(venue.id, "/admin/finanzas")
                      }
                      className="glass-pill cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold text-[#C4B5FD] hover:bg-white/10 disabled:opacity-60"
                    >
                      Reportes
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditVenue(venue)}
                      className="glass-pill cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold text-[#FF8A3D] hover:bg-white/10"
                    >
                      {editingVenueId === venue.id ? "Cerrar edición" : "Editar"}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === `status-${venue.id}`}
                      onClick={() => toggleVenueStatus(venue)}
                      className="glass-pill cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
                    >
                      {venue.status === "active"
                        ? "Suspender boliche"
                        : "Reactivar boliche"}
                    </button>
                  </div>
                </div>

                {editingVenueId === venue.id && (
                  <form
                    onSubmit={(e) => void saveVenueEdit(e, venue.id)}
                    className="grid gap-2 rounded-xl border border-white/10 bg-black/35 p-3 sm:grid-cols-2"
                  >
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={editDraft.name}
                      onChange={(e) =>
                        setEditDraft((d) => ({ ...d, name: e.target.value }))
                      }
                      placeholder="Nombre del boliche"
                      className="rounded-lg border border-white/15 bg-black/40 px-3 py-1.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={editDraft.city}
                      onChange={(e) =>
                        setEditDraft((d) => ({ ...d, city: e.target.value }))
                      }
                      placeholder="Ciudad"
                      className="rounded-lg border border-white/15 bg-black/40 px-3 py-1.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={editDraft.address}
                      onChange={(e) =>
                        setEditDraft((d) => ({ ...d, address: e.target.value }))
                      }
                      placeholder="Dirección"
                      className="rounded-lg border border-white/15 bg-black/40 px-3 py-1.5 text-xs text-white sm:col-span-2"
                    />
                    <input
                      type="text"
                      value={editDraft.description}
                      onChange={(e) =>
                        setEditDraft((d) => ({
                          ...d,
                          description: e.target.value,
                        }))
                      }
                      placeholder="Descripción"
                      className="rounded-lg border border-white/15 bg-black/40 px-3 py-1.5 text-xs text-white sm:col-span-2"
                    />
                    <div className="flex justify-end sm:col-span-2">
                      <button
                        type="submit"
                        disabled={busyId === `edit-${venue.id}`}
                        className="btn-pandapay-primary cursor-pointer rounded-lg px-4 py-1.5 text-xs font-bold text-white"
                      >
                        {busyId === `edit-${venue.id}`
                          ? "Guardando..."
                          : "Guardar cambios"}
                      </button>
                    </div>
                  </form>
                )}

                {paymentSettings && (
                  <div className="flex flex-wrap items-center gap-3 border-t border-white/10 pt-3 text-xs">
                    <span className="text-zinc-300">
                      Activa:{" "}
                      <strong className="text-white">
                        {paymentSettings.active_mode === "split"
                          ? "Split 1:N"
                          : "Centralizado"}
                      </strong>
                    </span>

                    <label className="flex cursor-pointer items-center gap-1.5 text-zinc-200">
                      <input
                        type="checkbox"
                        checked={paymentSettings.split_enabled}
                        onChange={(e) =>
                          updateVenuePayment(venue.id, {
                            splitEnabled: e.target.checked,
                          })
                        }
                        className="accent-[#7C3AED]"
                      />
                      Habilitar Split 1:N
                    </label>

                    <label className="flex cursor-pointer items-center gap-1.5 text-zinc-200">
                      <input
                        type="checkbox"
                        checked={paymentSettings.centralized_enabled}
                        onChange={(e) =>
                          updateVenuePayment(venue.id, {
                            centralizedEnabled: e.target.checked,
                          })
                        }
                        className="accent-[#FF6B2B]"
                      />
                      Habilitar Centralizado
                    </label>

                    <div className="flex items-center gap-1.5">
                      <span className="text-zinc-400">Comisión Split (bps):</span>
                      <input
                        type="number"
                        min={0}
                        max={5000}
                        value={bps}
                        onChange={(e) =>
                          setBpsByVenue((prev) => ({
                            ...prev,
                            [venue.id]: e.target.value,
                          }))
                        }
                        className="w-20 rounded-lg border border-white/15 bg-black/40 px-2 py-1 font-mono text-xs text-white"
                      />
                      <button
                        type="button"
                        disabled={busyId === `pay-${venue.id}`}
                        onClick={() =>
                          updateVenuePayment(venue.id, {
                            splitCommissionBps: Number(bps),
                          })
                        }
                        className="glass-pill cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold text-[#FF8A3D] hover:bg-white/10"
                      >
                        Guardar %
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </GlassCard>

      {/* Auditoría global reciente */}
      <GlassCard className="space-y-3">
        <h2 className="text-base font-bold text-white">
          Auditoría Reciente (Inmutable)
        </h2>
        <AuditLogList
          logs={recentAudits}
          emptyLabel="Sin eventos registrados todavía."
        />
      </GlassCard>
    </div>
  );
}
