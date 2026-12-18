"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getAvailablePresaleStock } from "@/modules/ticketing/contracts";
import { formatMoneyArsFromCents } from "@/modules/ticketing/recurrence";
import {
  TIER_CATEGORY_LABELS,
  computeTierRemainingCapacity,
} from "@/modules/ticketing/tier-capacity";
import type {
  EventReleaseMode,
  EventStatus,
  TicketTierCategory,
} from "@/types/domain";

export interface TemplateRow {
  id: string;
  name: string;
  day_of_week: number;
  release_mode: EventReleaseMode;
  advance_days: number;
  default_doors_open_time: string;
  default_doors_close_time: string;
}

export interface BatchRow {
  id: string;
  ticket_type_id: string;
  name: string;
  batch_order: number;
  price_cents: number;
  stock_total: number;
  stock_reserved: number;
  stock_sold: number;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
}

export interface TicketTypeRow {
  id: string;
  event_id: string;
  name: string;
  tier_category?: TicketTierCategory;
  total_capacity: number;
  entry_valid_from: string;
  entry_valid_until: string;
  batches: BatchRow[];
}

export interface EventRow {
  id: string;
  template_id: string | null;
  title: string;
  event_date: string;
  doors_open_at: string;
  doors_close_at: string;
  status: EventStatus;
  ticketTypes: TicketTypeRow[];
}

const WEEKDAYS = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];

export function TicketingManager({
  venueId,
  canManageTickets,
  canManagePresales,
  templates,
  events,
}: {
  venueId: string;
  canManageTickets: boolean;
  canManagePresales: boolean;
  templates: TemplateRow[];
  events: EventRow[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Evento puntual
  const [evTitle, setEvTitle] = useState("");
  const [evDate, setEvDate] = useState("");
  const [evOpen, setEvOpen] = useState("23:30");
  const [evClose, setEvClose] = useState("05:30");

  // Plantilla recurrente
  const [tplName, setTplName] = useState("");
  const [tplDay, setTplDay] = useState(6);
  const [tplMode, setTplMode] = useState<EventReleaseMode>("weekly");
  const [tplAdvanceDays, setTplAdvanceDays] = useState("30");
  const [tplTierName, setTplTierName] = useState("Entrada General");
  const [tplTierPricePesos, setTplTierPricePesos] = useState("10000");
  const [tplTierStock, setTplTierStock] = useState("200");

  // Tipo de entrada
  const [ttEventId, setTtEventId] = useState(events[0]?.id ?? "");
  const [ttName, setTtName] = useState("Entrada General");
  const [ttCategory, setTtCategory] = useState<TicketTierCategory>("general");
  const [ttCapacity, setTtCapacity] = useState("200");
  const [ttValidFrom, setTtValidFrom] = useState("");
  const [ttValidUntil, setTtValidUntil] = useState("");

  // Tanda de preventa
  const allTicketTypes = events.flatMap((ev) =>
    ev.ticketTypes.map((tt) => ({
      ...tt,
      label: `${ev.event_date} • ${ev.title} — ${tt.name}`,
    })),
  );
  const [batchTicketTypeId, setBatchTicketTypeId] = useState(
    allTicketTypes[0]?.id ?? "",
  );
  const [batchName, setBatchName] = useState("Preventa 1");
  const [batchOrder, setBatchOrder] = useState("1");
  const [batchPricePesos, setBatchPricePesos] = useState("12000");
  const [batchStock, setBatchStock] = useState("100");
  const [batchStartsAt, setBatchStartsAt] = useState("");
  const [batchEndsAt, setBatchEndsAt] = useState("");

  async function createEvent(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/ticketing/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueId,
          title: evTitle,
          eventDate: evDate,
          doorsOpenTime: evOpen,
          doorsCloseTime: evClose,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo crear el evento.");
        return;
      }
      setEvTitle("");
      setFeedback("Evento puntual publicado.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function createTemplate(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/ticketing/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueId,
          name: tplName,
          dayOfWeek: Number(tplDay),
          releaseMode: tplMode,
          advanceDays: Number(tplAdvanceDays),
          defaultTiersConfig: [
            {
              ticketTypeName: tplTierName || "General",
              totalCapacity: Number(tplTierStock) || 200,
              batchName: "Preventa 1",
              priceCents: Math.round(Number(tplTierPricePesos || "0") * 100),
              batchStock: Number(tplTierStock) || 200,
            },
          ],
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo crear la plantilla.");
        return;
      }
      setTplName("");
      setFeedback("Plantilla recurrente creada. Tocá 'Generar fechas' para publicarlas.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function materializeTemplate(templateId: string) {
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/ticketing/templates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ venueId, templateId }),
      });
      const data = (await res.json()) as {
        createdEvents?: unknown[];
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudieron generar las fechas.");
        return;
      }
      setFeedback(
        `Se publicaron ${data.createdEvents?.length ?? 0} fechas nuevas sin duplicados.`,
      );
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function createTicketType(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/ticketing/ticket-types", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueId,
          eventId: ttEventId,
          name: ttName,
          tierCategory: ttCategory,
          totalCapacity: Number(ttCapacity),
          entryValidFrom: ttValidFrom,
          entryValidUntil: ttValidUntil,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo crear el tipo de entrada.");
        return;
      }
      setFeedback("Tipo de entrada y horario de ingreso creados.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function createPresaleBatch(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/ticketing/presale-batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueId,
          ticketTypeId: batchTicketTypeId,
          name: batchName,
          batchOrder: Number(batchOrder),
          priceCents: Math.round(Number(batchPricePesos) * 100),
          stockTotal: Number(batchStock),
          startsAt: batchStartsAt,
          endsAt: batchEndsAt,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo crear la tanda.");
        return;
      }
      setFeedback("Tanda de preventa creada.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {errorMsg && (
        <p role="alert" className="rounded-2xl bg-rose-500/15 px-4 py-3 text-sm text-rose-200">
          {errorMsg}
        </p>
      )}
      {feedback && (
        <p className="rounded-2xl bg-emerald-500/15 px-4 py-3 text-sm text-emerald-200">
          {feedback}
        </p>
      )}

      {canManageTickets && (
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Evento puntual */}
          <GlassCard accent="violet" className="space-y-3">
            <h2 className="text-lg font-bold text-white">
              Evento / Fecha Específica
            </h2>
            <form onSubmit={createEvent} className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="Ej: Fiesta Fluor"
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                />
                <input
                  type="date"
                  required
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="time"
                  value={evOpen}
                  onChange={(e) => setEvOpen(e.target.value)}
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                />
                <input
                  type="time"
                  value={evClose}
                  onChange={(e) => setEvClose(e.target.value)}
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="btn-pandapay-primary w-full cursor-pointer rounded-xl px-4 py-2 text-sm font-semibold text-white"
              >
                Publicar fecha específica
              </button>
            </form>
          </GlassCard>

          {/* Plantilla recurrente */}
          <GlassCard accent="orange" className="space-y-3">
            <h2 className="text-lg font-bold text-white">
              Noche Recurrente (Semanal o Anticipada)
            </h2>
            <form onSubmit={createTemplate} className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="Ej: Sábados Clásicos"
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                />
                <select
                  value={tplDay}
                  onChange={(e) => setTplDay(Number(e.target.value))}
                  className="rounded-xl border border-white/15 bg-[#12101B] px-3 py-2 text-sm text-white"
                >
                  {WEEKDAYS.map((d, idx) => (
                    <option key={d} value={idx}>
                      Todos los {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={tplMode}
                  onChange={(e) => setTplMode(e.target.value as EventReleaseMode)}
                  className="rounded-xl border border-white/15 bg-[#12101B] px-3 py-2 text-sm text-white"
                >
                  <option value="weekly">Venta semanal</option>
                  <option value="advance">Venta anticipada</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={tplAdvanceDays}
                  onChange={(e) => setTplAdvanceDays(e.target.value)}
                  placeholder="Días anticipación"
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={tplTierName}
                  onChange={(e) => setTplTierName(e.target.value)}
                  placeholder="Tipo entrada"
                  className="rounded-xl border border-white/15 bg-black/40 px-2.5 py-2 text-xs text-white"
                />
                <input
                  type="number"
                  value={tplTierPricePesos}
                  onChange={(e) => setTplTierPricePesos(e.target.value)}
                  placeholder="Precio $"
                  className="rounded-xl border border-white/15 bg-black/40 px-2.5 py-2 text-xs text-white"
                />
                <input
                  type="number"
                  value={tplTierStock}
                  onChange={(e) => setTplTierStock(e.target.value)}
                  placeholder="Cupo"
                  className="rounded-xl border border-white/15 bg-black/40 px-2.5 py-2 text-xs text-white"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="glass-pill w-full cursor-pointer rounded-xl px-4 py-2 text-sm font-semibold text-white hover:bg-white/10"
              >
                Guardar plantilla recurrente
              </button>
            </form>

            {templates.length > 0 && (
              <div className="space-y-2 border-t border-white/10 pt-3">
                {templates.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2 text-xs"
                  >
                    <span className="text-zinc-200">
                      <strong className="text-white">{t.name}</strong> •{" "}
                      {WEEKDAYS[t.day_of_week]} ({t.release_mode})
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => materializeTemplate(t.id)}
                      className="cursor-pointer rounded-lg bg-[#FF6B2B]/25 px-2.5 py-1 font-semibold text-[#FF8A3D]"
                    >
                      Generar fechas
                    </button>
                  </div>
                ))}
              </div>
            )}
          </GlassCard>
        </div>
      )}

      {/* Tipos de entrada + Tandas de preventa */}
      {(canManageTickets || canManagePresales) && (
        <div className="grid gap-5 lg:grid-cols-2">
          {canManageTickets && (
            <GlassCard className="space-y-3">
              <h2 className="text-base font-bold text-white">
                Agregar Tipo de Entrada y Horario de Ingreso
              </h2>
              <form onSubmit={createTicketType} className="space-y-2.5">
                <select
                  required
                  value={ttEventId}
                  onChange={(e) => setTtEventId(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#12101B] px-3 py-2 text-xs text-white"
                >
                  <option value="">Seleccioná una fecha...</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.event_date} — {ev.title}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTtCategory("general");
                      if (!ttName || ttName === "Entrada VIP") {
                        setTtName("Entrada General");
                      }
                    }}
                    className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      ttCategory === "general"
                        ? "border-[#FF6B2B] bg-[#FF6B2B]/20 text-white"
                        : "border-white/10 bg-white/5 text-zinc-400"
                    }`}
                  >
                    Categoría General
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTtCategory("vip");
                      if (!ttName || ttName === "Entrada General") {
                        setTtName("Entrada VIP");
                      }
                    }}
                    className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      ttCategory === "vip"
                        ? "border-[#A855F7] bg-[#7C3AED]/30 text-white"
                        : "border-white/10 bg-white/5 text-zinc-400"
                    }`}
                  >
                    Categoría VIP
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={ttName}
                    onChange={(e) => setTtName(e.target.value)}
                    placeholder="General / VIP"
                    className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    value={ttCapacity}
                    onChange={(e) => setTtCapacity(e.target.value)}
                    placeholder="Cupo"
                    className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs text-zinc-400">
                  <div>
                    <label className="mb-1 block">Ingreso desde</label>
                    <input
                      type="datetime-local"
                      required
                      value={ttValidFrom}
                      onChange={(e) => setTtValidFrom(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-black/40 px-2.5 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block">Ingreso hasta</label>
                    <input
                      type="datetime-local"
                      required
                      value={ttValidUntil}
                      onChange={(e) => setTtValidUntil(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-black/40 px-2.5 py-2 text-xs text-white"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="glass-pill w-full cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-white"
                >
                  Crear tipo de entrada
                </button>
              </form>
            </GlassCard>
          )}

          {canManagePresales && (
            <GlassCard className="space-y-3">
              <h2 className="text-base font-bold text-white">
                Agregar Tanda de Preventa
              </h2>
              <form onSubmit={createPresaleBatch} className="space-y-2.5">
                <select
                  required
                  value={batchTicketTypeId}
                  onChange={(e) => setBatchTicketTypeId(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#12101B] px-3 py-2 text-xs text-white"
                >
                  <option value="">Seleccioná tipo de entrada...</option>
                  {allTicketTypes.map((tt) => (
                    <option key={tt.id} value={tt.id}>
                      {tt.label}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-4 gap-2">
                  <input
                    type="text"
                    required
                    value={batchName}
                    onChange={(e) => setBatchName(e.target.value)}
                    placeholder="Preventa 1"
                    className="col-span-2 rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    value={batchOrder}
                    onChange={(e) => setBatchOrder(e.target.value)}
                    placeholder="Orden"
                    className="rounded-xl border border-white/15 bg-black/40 px-2.5 py-2 text-xs text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    required
                    value={batchStock}
                    onChange={(e) => setBatchStock(e.target.value)}
                    placeholder="Cupo"
                    className="rounded-xl border border-white/15 bg-black/40 px-2.5 py-2 text-xs text-white"
                  />
                </div>
                <input
                  type="number"
                  min={0}
                  required
                  value={batchPricePesos}
                  onChange={(e) => setBatchPricePesos(e.target.value)}
                  placeholder="Precio en $ (ej: 12000)"
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white"
                />
                <div className="grid grid-cols-2 gap-2 text-xs text-zinc-400">
                  <div>
                    <label className="mb-1 block">Inicio preventa</label>
                    <input
                      type="datetime-local"
                      required
                      value={batchStartsAt}
                      onChange={(e) => setBatchStartsAt(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-black/40 px-2.5 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block">Fin preventa</label>
                    <input
                      type="datetime-local"
                      required
                      value={batchEndsAt}
                      onChange={(e) => setBatchEndsAt(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-black/40 px-2.5 py-2 text-xs text-white"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-pandapay-primary w-full cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-white"
                >
                  Crear tanda de preventa
                </button>
              </form>
            </GlassCard>
          )}
        </div>
      )}

      {/* Listado de fechas y preventas */}
      <GlassCard className="space-y-4">
        <h2 className="text-lg font-bold text-white">
          Fechas Publicadas y Tandas ({events.length})
        </h2>
        <div className="space-y-3">
          {events.map((ev) => (
            <div
              key={ev.id}
              className="space-y-2.5 rounded-xl border border-white/10 bg-white/5 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-white">
                    {ev.event_date} — {ev.title}
                  </p>
                  <p className="text-xs text-zinc-400">
                    {ev.template_id ? "Generado por plantilla recurrente" : "Evento puntual"}
                  </p>
                </div>
                <StatusBadge label={ev.status} tone="violet" />
              </div>

              <p className="text-[11px] text-zinc-400">
                Regla activa: la venta se frena al alcanzar el cupo máximo y el
                QR del cliente se desbloquea recién 30 minutos antes del inicio
                del evento.
              </p>
              {ev.ticketTypes.map((tt) => {
                const tierCat: TicketTierCategory =
                  tt.tier_category === "vip" ? "vip" : "general";
                const tierRemaining = computeTierRemainingCapacity(
                  tt.total_capacity,
                  tt.batches,
                );
                return (
                <div
                  key={tt.id}
                  className="space-y-1.5 rounded-lg border border-white/10 bg-black/25 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <strong className="text-white">{tt.name}</strong>
                      <StatusBadge
                        label={TIER_CATEGORY_LABELS[tierCat]}
                        tone={tierCat === "vip" ? "violet" : "orange"}
                      />
                      <span className="font-mono text-[11px] text-zinc-300">
                        Cupo libre: {tierRemaining}/{tt.total_capacity}
                      </span>
                    </div>
                    <span className="text-zinc-400">
                      Ingreso:{" "}
                      {new Date(tt.entry_valid_from).toLocaleTimeString("es-AR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                      a{" "}
                      {new Date(tt.entry_valid_until).toLocaleTimeString("es-AR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  {tt.batches.map((b) => (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-zinc-300"
                    >
                      <span>
                        Tanda #{b.batch_order}: {b.name}
                      </span>
                      <span className="font-mono text-[#FF8A3D]">
                        {formatMoneyArsFromCents(b.price_cents)} • Cupo libre:{" "}
                        {getAvailablePresaleStock({
                          batchId: b.id,
                          ticketTypeId: b.ticket_type_id,
                          venueId,
                          priceCents: b.price_cents,
                          stockTotal: b.stock_total,
                          stockReserved: b.stock_reserved,
                          stockSold: b.stock_sold,
                          startsAt: b.starts_at,
                          endsAt: b.ends_at,
                          isActive: b.is_active,
                        })}
                        /{b.stock_total}
                      </span>
                    </div>
                  ))}
                </div>
                );
              })}
            </div>
          ))}
        </div>
      </GlassCard>
    </div>
  );
}
