"use client";

import { useMemo, useState } from "react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDateTimeArs } from "@/lib/date/format";

export interface AuditLogItem {
  id: string;
  venue_id?: string | null;
  venue_name?: string | null;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  after_data?: Record<string, unknown> | null;
  created_at: string;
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

  const roles = useMemo(() => {
    const set = new Set(logs.map((l) => l.actor_role));
    return ["all", ...Array.from(set)];
  }, [logs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((log) => {
      if (roleFilter !== "all" && log.actor_role !== roleFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.entity_type.toLowerCase().includes(q) ||
        (log.venue_name ?? "").toLowerCase().includes(q)
      );
    });
  }, [logs, query, roleFilter]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filtrar por acción, entidad o boliche..."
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
              {r === "all" ? "Todos los roles" : r}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <p className="text-xs text-zinc-400">{emptyLabel}</p>
      ) : (
        <div className="space-y-2 text-xs">
          {filtered.map((log) => (
            <div
              key={log.id}
              className="space-y-1.5 rounded-xl border border-white/5 bg-white/5 px-3.5 py-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-white">
                    {log.action}
                  </span>
                  {log.venue_name && (
                    <StatusBadge label={log.venue_name} tone="violet" />
                  )}
                </div>
                <span className="text-zinc-400">
                  {log.actor_role} • {log.entity_type} •{" "}
                  {formatDateTimeArs(log.created_at)}
                </span>
              </div>
              {log.after_data && Object.keys(log.after_data).length > 0 && (
                <p className="truncate font-mono text-[11px] text-zinc-400">
                  {JSON.stringify(log.after_data)}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
