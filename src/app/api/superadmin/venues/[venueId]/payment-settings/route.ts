import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import { requireSuperadminApi } from "@/modules/auth/api-guards";
import type { PaymentMode } from "@/types/domain";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ venueId: string }> },
) {
  const guard = await requireSuperadminApi();
  if (!guard.ok) return guard.response;

  const { venueId } = await context.params;
  let body: {
    splitEnabled?: boolean;
    centralizedEnabled?: boolean;
    splitCommissionBps?: number;
    activeMode?: PaymentMode;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: current } = await admin
    .from("venue_payment_settings")
    .select("*")
    .eq("venue_id", venueId)
    .maybeSingle();

  if (!current) {
    return NextResponse.json(
      { error: "Configuración financiera del boliche no encontrada." },
      { status: 404 },
    );
  }

  const splitEnabled = body.splitEnabled ?? (current.split_enabled as boolean);
  const centralizedEnabled =
    body.centralizedEnabled ?? (current.centralized_enabled as boolean);
  const splitCommissionBps =
    body.splitCommissionBps ?? (current.split_commission_bps as number);

  if (
    !Number.isInteger(splitCommissionBps) ||
    splitCommissionBps < 0 ||
    splitCommissionBps > 5000
  ) {
    return NextResponse.json(
      { error: "La comisión de Split debe estar entre 0 % y 50 % (0..5000 bps)." },
      { status: 400 },
    );
  }

  let activeMode: PaymentMode =
    body.activeMode ?? (current.active_mode as PaymentMode);

  if (activeMode === "split" && !splitEnabled && centralizedEnabled) {
    activeMode = "centralized";
  } else if (activeMode === "centralized" && !centralizedEnabled && splitEnabled) {
    activeMode = "split";
  }

  const { data: updated, error } = await admin
    .from("venue_payment_settings")
    .update({
      split_enabled: splitEnabled,
      centralized_enabled: centralizedEnabled,
      active_mode: activeMode,
      split_commission_bps: splitCommissionBps,
      updated_by: guard.actor.profile.id,
    })
    .eq("venue_id", venueId)
    .select("*")
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "No se pudo actualizar la configuración financiera." },
      { status: 400 },
    );
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: "superadmin",
    action: "venue_payment_settings_updated",
    entityType: "venue_payment_settings",
    entityId: venueId,
    beforeData: {
      split_enabled: current.split_enabled,
      centralized_enabled: current.centralized_enabled,
      active_mode: current.active_mode,
      split_commission_bps: current.split_commission_bps,
    },
    afterData: {
      split_enabled: updated.split_enabled,
      centralized_enabled: updated.centralized_enabled,
      active_mode: updated.active_mode,
      split_commission_bps: updated.split_commission_bps,
    },
  });

  return NextResponse.json({ settings: updated });
}
