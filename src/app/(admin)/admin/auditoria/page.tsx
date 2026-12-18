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
    .select("id, actor_role, action, entity_type, entity_id, created_at")
    .eq("venue_id", venue.id)
    .order("created_at", { ascending: false })
    .limit(40);

  return (
    <GlassCard className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-white">
            Auditoría — {venue.name}
          </h1>
          <p className="text-xs text-zinc-400">
            Bitácora inmutable de acciones administrativas y cambios de
            modalidad del boliche.
          </p>
        </div>
        <StatusBadge label="Solo lectura" tone="neutral" />
      </div>

      <div className="space-y-2 text-xs">
        {(logs ?? []).length === 0 ? (
          <p className="text-zinc-400">Todavía no hay registros para este boliche.</p>
        ) : (
          (logs ?? []).map((log) => (
            <div
              key={log.id as string}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/5 px-3.5 py-2.5"
            >
              <span className="font-mono text-white">
                {log.action as string}
              </span>
              <span className="text-zinc-400">
                {log.actor_role as string} • {log.entity_type as string} •{" "}
                {new Date(log.created_at as string).toLocaleString("es-AR")}
              </span>
            </div>
          ))
        )}
      </div>
    </GlassCard>
  );
}
