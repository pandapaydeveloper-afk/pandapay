import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import { requireSuperadminApi } from "@/modules/auth/api-guards";

export async function PATCH(request: NextRequest) {
  const guard = await requireSuperadminApi();
  if (!guard.ok) return guard.response;

  let body: {
    commercialWhatsappNumber?: string | null;
    defaultSplitCommissionBps?: number;
    maintenanceMode?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: current } = await admin
    .from("global_settings")
    .select("*")
    .eq("id", 1)
    .single();

  let whatsapp: string | null | undefined = undefined;
  if (body.commercialWhatsappNumber !== undefined) {
    const digits = (body.commercialWhatsappNumber ?? "").replace(/\D/g, "");
    if (digits.length === 0) {
      whatsapp = null;
    } else if (digits.length < 8 || digits.length > 15) {
      return NextResponse.json(
        { error: "El número de WhatsApp debe tener entre 8 y 15 dígitos sin '+'." },
        { status: 400 },
      );
    } else {
      whatsapp = digits;
    }
  }

  const defaultBps =
    body.defaultSplitCommissionBps ??
    (current?.default_split_commission_bps as number);
  if (!Number.isInteger(defaultBps) || defaultBps < 0 || defaultBps > 5000) {
    return NextResponse.json(
      { error: "La comisión base debe estar entre 0 y 5000 bps." },
      { status: 400 },
    );
  }

  const { data: updated, error } = await admin
    .from("global_settings")
    .update({
      commercial_whatsapp_number:
        whatsapp !== undefined ? whatsapp : current?.commercial_whatsapp_number,
      default_split_commission_bps: defaultBps,
      maintenance_mode:
        body.maintenanceMode ?? (current?.maintenance_mode as boolean),
      updated_by: guard.actor.profile.id,
    })
    .eq("id", 1)
    .select("*")
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "No se pudo actualizar global_settings." },
      { status: 400 },
    );
  }

  await recordAuditLog({
    venueId: null,
    actorProfileId: guard.actor.profile.id,
    actorRole: "superadmin",
    action: "global_settings_updated",
    entityType: "global_settings",
    entityId: "1",
    beforeData: current ?? undefined,
    afterData: updated,
  });

  return NextResponse.json({ settings: updated });
}
