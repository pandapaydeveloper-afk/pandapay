"use client";

import { useMemo, useState } from "react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDateTimeArs } from "@/lib/date/format";
import { formatMoneyArsFromCents } from "@/modules/ticketing/recurrence";

export interface AuditLogItem {
  id: string;
  venue_id?: string | null;
  venue_name?: string | null;
  actor_name?: string | null;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  before_data?: Record<string, unknown> | null;
  after_data?: Record<string, unknown> | null;
  created_at: string;
}

type AuditCategory =
  | "all"
  | "staff"
  | "qr"
  | "ticketing"
  | "catalog"
  | "finance_team";

const CATEGORY_TABS: Array<{ id: AuditCategory; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "staff", label: "Staff (Ingreso / Salida)" },
  { id: "qr", label: "Consumo QR" },
  { id: "ticketing", label: "Eventos y Entradas" },
  { id: "catalog", label: "Ítems y Precios" },
  { id: "finance_team", label: "Finanzas y Equipo" },
];

const ROLE_LABELS: Record<string, string> = {
  owner: "Dueño",
  manager: "Encargado",
  door_staff: "Staff Puerta",
  bar_staff: "Staff Barra",
  superadmin: "Superadmin",
  buyer: "Cliente",
  system: "Sistema",
};

const ACTION_META: Record<
  string,
  {
    title: string;
    category: Exclude<AuditCategory, "all">;
    tone: "success" | "orange" | "violet" | "neutral" | "danger";
  }
> = {
  staff_login: {
    title: "Ingreso de Staff (Login)",
    category: "staff",
    tone: "success",
  },
  staff_logout: {
    title: "Salida de Staff (Deslogueo)",
    category: "staff",
    tone: "orange",
  },
  qr_consumed: {
    title: "Consumo de QR validado",
    category: "qr",
    tone: "success",
  },
  qr_passes_emitted: {
    title: "Emisión de Entradas / QRs",
    category: "ticketing",
    tone: "violet",
  },
  courtesy_free_granted: {
    title: "Pase FREE otorgado",
    category: "ticketing",
    tone: "orange",
  },
  event_created: {
    title: "Evento creado",
    category: "ticketing",
    tone: "violet",
  },
  event_updated: {
    title: "Evento actualizado",
    category: "ticketing",
    tone: "violet",
  },
  ticket_type_created: {
    title: "Tipo de entrada creado",
    category: "ticketing",
    tone: "violet",
  },
  presale_batch_created: {
    title: "Tanda de preventa creada",
    category: "ticketing",
    tone: "violet",
  },
  event_template_created: {
    title: "Noche recurrente creada",
    category: "ticketing",
    tone: "violet",
  },
  event_template_materialized: {
    title: "Fechas recurrentes publicadas",
    category: "ticketing",
    tone: "violet",
  },
  product_created: {
    title: "Ítem / producto creado",
    category: "catalog",
    tone: "orange",
  },
  product_updated: {
    title: "Ítem / producto actualizado",
    category: "catalog",
    tone: "orange",
  },
  product_price_updated: {
    title: "Precio de ítem actualizado",
    category: "catalog",
    tone: "orange",
  },
  product_deleted: {
    title: "Ítem / producto eliminado",
    category: "catalog",
    tone: "danger",
  },
  product_category_created: {
    title: "Categoría creada",
    category: "catalog",
    tone: "neutral",
  },
  product_presale_created: {
    title: "Preventa de barra creada",
    category: "catalog",
    tone: "orange",
  },
  product_presale_updated: {
    title: "Preventa de barra actualizada",
    category: "catalog",
    tone: "orange",
  },
  staff_created: {
    title: "Alta de personal",
    category: "finance_team",
    tone: "violet",
  },
  staff_updated: {
    title: "Cambio en personal / permisos",
    category: "finance_team",
    tone: "violet",
  },
  payment_mode_change_pending: {
    title: "Solicitud de cambio de cobro",
    category: "finance_team",
    tone: "orange",
  },
  payment_mode_change_approved: {
    title: "Cambio de modalidad aprobado",
    category: "finance_team",
    tone: "success",
  },
  payment_mode_change_rejected: {
    title: "Cambio de modalidad rechazado",
    category: "finance_team",
    tone: "danger",
  },
  venue_profile_updated: {
    title: "Perfil del boliche actualizado",
    category: "finance_team",
    tone: "neutral",
  },
  venue_schedules_updated: {
    title: "Horarios fijos actualizados",
    category: "finance_team",
    tone: "neutral",
  },
  venue_carousel_updated: {
    title: "Carrusel de fotos actualizado",
    category: "finance_team",
    tone: "neutral",
  },
};

function getActionMeta(action: string, entityType: string) {
  if (ACTION_META[action]) return ACTION_META[action];
  if (entityType.includes("product")) {
    return { title: action, category: "catalog" as const, tone: "orange" as const };
  }
  if (
    entityType.includes("event") ||
    entityType.includes("ticket") ||
    entityType.includes("batch")
  ) {
    return { title: action, category: "ticketing" as const, tone: "violet" as const };
  }
  if (entityType.includes("qr")) {
    return { title: action, category: "qr" as const, tone: "success" as const };
  }
  return { title: action, category: "finance_team" as const, tone: "neutral" as const };
}

function buildHumanSummary(log: AuditLogItem): string {
  const after = log.after_data ?? {};
  const before = log.before_data ?? {};

  if (log.action === "staff_login") {
    const user = String(after.username ?? after.staff_name ?? "Staff");
    return `Ingresó @${user} (${ROLE_LABELS[log.actor_role] ?? log.actor_role}) el ${formatDateTimeArs(String(after.login_at ?? log.created_at))}.`;
  }

  if (log.action === "staff_logout") {
    const user = String(after.username ?? after.staff_name ?? "Personal");
    return `Cerró sesión @${user} (${ROLE_LABELS[log.actor_role] ?? log.actor_role}) a las ${formatDateTimeArs(String(after.logout_at ?? log.created_at))}.`;
  }

  if (log.action === "qr_consumed") {
    const buyer = String(after.buyer_name ?? "Cliente PandaPay");
    const dniOrEmail = [
      after.buyer_dni ? `DNI ${String(after.buyer_dni)}` : null,
      after.buyer_email ? String(after.buyer_email) : null,
    ]
      .filter(Boolean)
      .join(" • ");
    const item = String(after.label ?? "QR");
    const staff = after.staff_username
      ? ` por @${String(after.staff_username)}`
      : "";
    return `Consumido por ${buyer}${dniOrEmail ? ` (${dniOrEmail})` : ""} — ${item}${staff}.`;
  }

  if (log.action === "qr_passes_emitted") {
    const buyer = String(after.buyer_name ?? after.buyer_email ?? "Cliente");
    const count = String(after.qr_count ?? 1);
    const items = String(after.items_summary ?? "Entradas / Consumiciones");
    return `Emitidos ${count} QR(s) para ${buyer}: ${items}.`;
  }

  if (log.action === "courtesy_free_granted") {
    const buyer = String(
      after.buyer_name ?? after.buyer_email ?? after.buyer_dni ?? "Cliente",
    );
    return `Otorgados ${String(after.quantity ?? 1)} pases FREE de ${String(after.item_label ?? "")} a ${buyer}.`;
  }

  if (
    log.action === "product_price_updated" &&
    typeof after.price_cents === "number"
  ) {
    const oldPrice =
      typeof before.price_cents === "number"
        ? formatMoneyArsFromCents(before.price_cents)
        : "anterior";
    const newPrice = formatMoneyArsFromCents(after.price_cents);
    const prodName = String(before.name ?? after.name ?? "Producto");
    return `${prodName}: precio cambiado de ${oldPrice} a ${newPrice}.`;
  }

  if (log.action === "product_created" && after.name) {
    const price =
      typeof after.price_cents === "number"
        ? formatMoneyArsFromCents(after.price_cents)
        : "";
    return `Nuevo ítem "${String(after.name)}"${price ? ` (${price})` : ""}.`;
  }

  if (log.action === "event_created" && after.title) {
    return `Evento "${String(after.title)}" para el ${String(after.event_date ?? "")}.`;
  }

  if (log.action === "ticket_type_created" && after.name) {
    return `Entrada "${String(after.name)}" (${String(after.tier_category ?? "general").toUpperCase()}, cupo ${String(after.total_capacity ?? "")}).`;
  }

  if (log.action === "presale_batch_created" && after.name) {
    const price =
      typeof after.price_cents === "number"
        ? formatMoneyArsFromCents(after.price_cents)
        : "";
    return `Tanda "${String(after.name)}"${price ? ` a ${price}` : ""} (stock ${String(after.stock_total ?? "")}).`;
  }

  const entries = Object.entries(after).slice(0, 4);
  if (entries.length === 0) return `Entidad ${log.entity_type} (${log.entity_id}).`;
  return entries.map(([k, v]) => `${k}: ${String(v)}`).join(" • ");
}

export function AuditLogList({
  logs,
  emptyLabel = "Todavía no hay registros de auditoría.",
}: {
  logs: AuditLogItem[];
  emptyLabel?: string;
}) {
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState<AuditCategory>("all");

  const roles = useMemo(() => {
    const set = new Set(logs.map((l) => l.actor_role));
    return ["all", ...Array.from(set)];
  }, [logs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((log) => {
      const meta = getActionMeta(log.action, log.entity_type);
      if (categoryFilter !== "all" && meta.category !== categoryFilter) {
        return false;
      }
      if (roleFilter !== "all" && log.actor_role !== roleFilter) return false;
      if (!q) return true;
      const summary = buildHumanSummary(log).toLowerCase();
      return (
        meta.title.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.entity_type.toLowerCase().includes(q) ||
        summary.includes(q) ||
        (log.actor_name ?? "").toLowerCase().includes(q) ||
        (log.venue_name ?? "").toLowerCase().includes(q)
      );
    });
  }, [logs, query, roleFilter, categoryFilter]);

  return (
    <div className="space-y-4">
      {/* Filtros rápidos por categoría */}
      <div className="flex flex-wrap gap-1.5">
        {CATEGORY_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setCategoryFilter(tab.id)}
            className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              categoryFilter === tab.id
                ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white shadow"
                : "glass-pill text-zinc-300 hover:bg-white/10 hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por persona, DNI, acción, ítem, evento o usuario..."
          className="min-w-[210px] flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-zinc-500"
        />
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          aria-label="Filtrar por rol"
          className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
        >
          {roles.map((r) => (
            <option key={r} value={r}>
              {r === "all" ? "Todos los roles" : (ROLE_LABELS[r] ?? r)}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <p className="text-xs text-zinc-400">{emptyLabel}</p>
      ) : (
        <div className="space-y-2.5 text-xs">
          {filtered.map((log) => {
            const meta = getActionMeta(log.action, log.entity_type);
            const summary = buildHumanSummary(log);
            const roleLabel = ROLE_LABELS[log.actor_role] ?? log.actor_role;

            return (
              <div
                key={log.id}
                className="space-y-1.5 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge label={meta.title} tone={meta.tone} />
                    {log.venue_name && (
                      <StatusBadge label={log.venue_name} tone="violet" />
                    )}
                    <span className="text-[11px] font-semibold text-zinc-200">
                      {log.actor_name ? `${log.actor_name} (${roleLabel})` : roleLabel}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-zinc-400">
                    {formatDateTimeArs(log.created_at)}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-zinc-100">
                  {summary}
                </p>

                {log.after_data && Object.keys(log.after_data).length > 0 && (
                  <details className="text-[11px] text-zinc-400">
                    <summary className="cursor-pointer select-none hover:text-zinc-200">
                      Ver detalle técnico
                    </summary>
                    <pre className="mt-1.5 overflow-x-auto rounded-lg bg-black/45 p-2 font-mono text-[10px] text-zinc-300">
                      {JSON.stringify(
                        {
                          action: log.action,
                          before: log.before_data ?? undefined,
                          after: log.after_data,
                        },
                        null,
                        2,
                      )}
                    </pre>
                  </details>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
