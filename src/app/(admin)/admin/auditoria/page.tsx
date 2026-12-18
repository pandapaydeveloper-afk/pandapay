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
      "id, actor_role, action, entity_type, entity_id, after_data, created_at",
    )
    .eq("venue_id", venue.id)
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <GlassCard className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-white">
            Auditoría — {venue.name}
          </h1>
          <p className="text-xs text-zinc-400">
            Bitácora inmutable de acciones administrativas, equipo, ventas y
            cambios de modalidad del boliche.
          </p>
        </div>
        <StatusBadge label="Solo lectura" tone="neutral" />
      </div>

      <AuditLogList
        logs={(logs ?? []) as AuditLogItem[]}
        emptyLabel="Todavía no hay registros para este boliche."
      />
    </GlassCard>
  );
}
