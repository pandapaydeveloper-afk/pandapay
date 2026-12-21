import {
  AuditLogList,
  type AuditLogItem,
} from "@/components/shared/AuditLogList";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireVenueAdminContext } from "@/modules/auth/server";

export default async function AdminAuditoriaPage() {
  const { venue } = await requireVenueAdminContext({
    requiredPermission: "audits.view",
  });

  const admin = createSupabaseAdminClient();
  const { data: logs } = await admin
    .from("audit_logs")
    .select(
      "id, actor_profile_id, actor_role, action, entity_type, entity_id, before_data, after_data, created_at",
    )
    .eq("venue_id", venue.id)
    .order("created_at", { ascending: false })
    .limit(150);

  const rawLogs = logs ?? [];
  const profileIds = Array.from(
    new Set(
      rawLogs
        .map((l) => l.actor_profile_id as string | null)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const { data: actorProfiles } = profileIds.length
    ? await admin
        .from("profiles")
        .select("id, full_name, email")
        .in("id", profileIds)
    : { data: [] };

  const actorNameById = new Map<string, string>(
    (actorProfiles ?? []).map((p) => [
      p.id as string,
      (p.full_name as string | null) || (p.email as string | null) || "Usuario",
    ]),
  );

  const enrichedLogs: AuditLogItem[] = rawLogs.map((row) => ({
    id: row.id as string,
    actor_name: row.actor_profile_id
      ? (actorNameById.get(row.actor_profile_id as string) ?? null)
      : null,
    actor_role: row.actor_role as string,
    action: row.action as string,
    entity_type: row.entity_type as string,
    entity_id: row.entity_id as string,
    before_data: (row.before_data as Record<string, unknown> | null) ?? null,
    after_data: (row.after_data as Record<string, unknown> | null) ?? null,
    created_at: row.created_at as string,
  }));

  return (
    <GlassCard className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-white">
            Auditoría — {venue.name}
          </h1>
          <p className="text-xs text-zinc-400">
            Registro completo e inmutable: ingresos/salidas de staff, consumos de
            QR por persona, emisión de entradas, eventos e ítems del boliche.
          </p>
        </div>
        <StatusBadge label="Bitácora detallada" tone="violet" />
      </div>

      <AuditLogList
        logs={enrichedLogs}
        emptyLabel="Todavía no hay registros para este boliche."
      />
    </GlassCard>
  );
}
