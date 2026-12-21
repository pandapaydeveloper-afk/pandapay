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

/**
 * Registra en audit_logs el consumo efectivo de un QR vinculado a la persona que lo consumió
 * y al usuario del staff que realizó la validación en puerta o entrega en barra.
 */
export async function recordQrConsumptionAudit(params: {
  qrPassId: string;
  venueId: string;
  staffProfileId: string;
  staffRole: string;
  staffUsername?: string | null;
  staffName?: string | null;
  pickupPin?: string | null;
}): Promise<void> {
  const admin = createSupabaseAdminClient();
  const { data: pass } = await admin
    .from("qr_passes")
    .select("id, buyer_id, pass_type, label_snapshot, used_at, pickup_pin")
    .eq("id", params.qrPassId)
    .maybeSingle();

  if (!pass) return;

  const { data: buyer } = await admin
    .from("profiles")
    .select("full_name, email, dni")
    .eq("id", pass.buyer_id as string)
    .maybeSingle();

  await recordAuditLog({
    venueId: params.venueId,
    actorProfileId: params.staffProfileId,
    actorRole: params.staffRole,
    action: "qr_consumed",
    entityType: "qr_passes",
    entityId: params.qrPassId,
    afterData: {
      pass_type: pass.pass_type,
      label: pass.label_snapshot,
      buyer_id: pass.buyer_id,
      buyer_name: buyer?.full_name ?? "Cliente PandaPay",
      buyer_email: buyer?.email ?? null,
      buyer_dni: buyer?.dni ?? null,
      staff_username: params.staffUsername ?? null,
      staff_name: params.staffName ?? null,
      pickup_pin: params.pickupPin ?? pass.pickup_pin ?? null,
      consumed_at: pass.used_at ?? new Date().toISOString(),
    },
  });
}
