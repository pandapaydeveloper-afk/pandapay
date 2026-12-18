import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { AuditLogInput } from "@/modules/audit/contracts";

/**
 * Registra una acción administrativa o de seguridad en audit_logs desde el servidor.
 * Nunca falla silenciosamente sin dejar traza en consola del servidor si hay un error de red.
 */
export async function recordAuditLog(input: AuditLogInput): Promise<void> {
  const admin = createSupabaseAdminClient();

  const { error } = await admin.from("audit_logs").insert({
    venue_id: input.venueId,
    actor_profile_id: input.actorProfileId,
    actor_role: input.actorRole,
    action: input.action,
    entity_type: input.entityType,
    entity_id: input.entityId,
    before_data: input.beforeData ?? null,
    after_data: input.afterData ?? null,
    ip_address: input.ipAddress ?? null,
  });

  if (error) {
    console.error("[audit_logs] Error al registrar auditoría:", error.message);
  }
}
