"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  WEEKDAY_LABELS_ES,
  formatTimeShort,
  inferClosesNextDay,
  isVenueOpenAt,
} from "@/modules/venues/schedules";
import type { VenueSchedule } from "@/types/domain";

export function ScheduleManager({
  venueId,
  venueName,
  initialSchedules,
  initialSyncSales,
  initialSyncStaff,
}: {
  venueId: string;
  venueName: string;
  initialSchedules: VenueSchedule[];
  initialSyncSales: boolean;
  initialSyncStaff: boolean;
}) {
  const router = useRouter();
  const [dayOfWeek, setDayOfWeek] = useState(6);
  const [openTime, setOpenTime] = useState("01:00");
  const [closeTime, setCloseTime] = useState("05:00");
  const [closesNextDay, setClosesNextDay] = useState(false);
  const [label, setLabel] = useState("");
  const [syncSales, setSyncSales] = useState(initialSyncSales);
  const [syncStaff, setSyncStaff] = useState(initialSyncStaff);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const openNow = isVenueOpenAt(
    initialSchedules.map((s) => ({
      dayOfWeek: s.day_of_week,
      openTime: s.open_time,
      closeTime: s.close_time,
      closesNextDay: s.closes_next_day,
      isActive: s.is_active,
    })),
  );

  const inferredNextDay = inferClosesNextDay(openTime, closeTime, closesNextDay);

  async function handleAddSchedule(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueId,
          dayOfWeek,
          openTime,
          closeTime,
          closesNextDay: inferredNextDay,
          label: label.trim() || null,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo guardar el horario.");
        return;
      }
      setLabel("");
      setFeedback("Horario fijo agregado sin solapamientos.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSync() {
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/schedules", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueId,
          syncSalesWithSchedule: syncSales,
          syncStaffWithSchedule: syncStaff,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo guardar la sincronización.");
        return;
      }
      setFeedback("Sincronización operativa actualizada.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggleSchedule(s: VenueSchedule) {
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/schedules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueId,
          scheduleId: s.id,
          isActive: !s.is_active,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo actualizar el estado.");
        return;
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function deleteSchedule(scheduleId: string) {
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await fetch(
        `/api/admin/schedules?venueId=${encodeURIComponent(venueId)}&scheduleId=${encodeURIComponent(scheduleId)}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setErrorMsg(data.error ?? "No se pudo eliminar.");
        return;
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <GlassCard accent="violet" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-white">
              Horarios Fijos de Apertura y Cierre — {venueName}
            </h1>
            <p className="text-xs text-zinc-300">
              Programación recurrente por día y franja horaria (ej. sábados de
              01:00 a 05:00 hs) con validación de solapamientos y sincronización operativa.
            </p>
          </div>
          <StatusBadge
            label={
              initialSchedules.filter((s) => s.is_active).length === 0
                ? "Sin restricción horaria"
                : openNow
                  ? "Abierto según horario"
                  : "Fuera de horario"
            }
            tone={openNow ? "success" : "orange"}
          />
        </div>

        {errorMsg && (
          <p role="alert" className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </p>
        )}
        {feedback && (
          <p className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
            {feedback}
          </p>
        )}

        <form onSubmit={handleAddSchedule} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <label className="block text-xs text-zinc-300">Día</label>
              <select
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(Number(e.target.value))}
                className="w-full rounded-xl border border-white/15 bg-[#12101B] px-3 py-2 text-sm text-white"
              >
                {WEEKDAY_LABELS_ES.map((name, idx) => (
                  <option key={name} value={idx}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs text-zinc-300">Apertura</label>
              <input
                type="time"
                required
                value={openTime}
                onChange={(e) => setOpenTime(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs text-zinc-300">Cierre</label>
              <input
                type="time"
                required
                value={closeTime}
                onChange={(e) => setCloseTime(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs text-zinc-300">
                Etiqueta (opcional)
              </label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Ej: Noche Central"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={inferredNextDay}
              onChange={(e) => setClosesNextDay(e.target.checked)}
              className="h-4 w-4 accent-[#FF6B2B]"
            />
            El cierre ocurre al día siguiente (ej. abre 23:30 y cierra 05:30)
          </label>

          <button
            type="submit"
            disabled={busy}
            className="btn-pandapay-primary cursor-pointer rounded-xl px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy ? "Validando..." : "Agregar franja horaria"}
          </button>
        </form>
      </GlassCard>

      <GlassCard accent="orange" className="space-y-3">
        <h2 className="text-base font-bold text-white">
          Sincronización Operativa con Ventas y Puerta / Barra
        </h2>
        <p className="text-xs text-zinc-300">
          Elegí si el horario fijo restringe automáticamente las operaciones fuera
          de turno (las <strong>entradas y preventas anticipadas de barra</strong> siguen
          habilitadas en su ventana previa).
        </p>
        <div className="space-y-2.5 rounded-xl border border-white/10 bg-white/5 p-3">
          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-white">
            <input
              type="checkbox"
              checked={syncSales}
              onChange={(e) => setSyncSales(e.target.checked)}
              className="h-4 w-4 accent-[#FF6B2B]"
            />
            Sincronizar ventas regulares de barra con el horario fijo de apertura/cierre
          </label>
          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-white">
            <input
              type="checkbox"
              checked={syncStaff}
              onChange={(e) => setSyncStaff(e.target.checked)}
              className="h-4 w-4 accent-[#7C3AED]"
            />
            Sincronizar validaciones de puerta y barra (escanear QR solo en horario operativo)
          </label>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSaveSync()}
          className="glass-pill cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
        >
          Guardar sincronización operativa
        </button>
      </GlassCard>

      <GlassCard className="space-y-3">
        <h2 className="text-base font-bold text-white">
          Franjas Programadas ({initialSchedules.length})
        </h2>
        {initialSchedules.length === 0 ? (
          <p className="text-xs text-zinc-400">
            No cargaste horarios fijos todavía.
          </p>
        ) : (
          <div className="space-y-2">
            {initialSchedules.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-sm text-white">
                    {WEEKDAY_LABELS_ES[s.day_of_week]}
                  </strong>
                  <span className="font-mono text-[#FF8A3D]">
                    {formatTimeShort(s.open_time)} → {formatTimeShort(s.close_time)}
                    {s.closes_next_day ? " (+1 día)" : ""}
                  </span>
                  {s.label && (
                    <span className="text-zinc-300">• {s.label}</span>
                  )}
                  <StatusBadge
                    label={s.is_active ? "Activo" : "Pausado"}
                    tone={s.is_active ? "success" : "neutral"}
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void toggleSchedule(s)}
                    className="glass-pill cursor-pointer rounded-lg px-2.5 py-1 text-white"
                  >
                    {s.is_active ? "Pausar" : "Activar"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void deleteSchedule(s.id)}
                    className="cursor-pointer rounded-lg bg-rose-500/20 px-2.5 py-1 text-rose-200"
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
