import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireVenueApiPermission } from "@/modules/auth/api-guards";
import { evaluatePaymentModeChangeRequest } from "@/modules/payments/modalities";
import type { PaymentMode, VenuePaymentSettings } from "@/types/domain";

export async function POST(request: NextRequest) {
  let body: {
    venueId?: string;
    requestedMode?: PaymentMode;
    reason?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  const requestedMode = body.requestedMode;
  if (!venueId || (requestedMode !== "split" && requestedMode !== "centralized")) {
    return NextResponse.json(
      { error: "Indicá boliche y modalidad solicitada válida." },
      { status: 400 },
    );
  }

  const guard = await requireVenueApiPermission(venueId, {
    requireOwner: true,
  });
  if (!guard.ok) return guard.response;

  const admin = createSupabaseAdminClient();

  const [{ data: settings }, { data: pendingReq }] = await Promise.all([
    admin
      .from("venue_payment_settings")
      .select("*")
      .eq("venue_id", venueId)
      .single<VenuePaymentSettings>(),
    admin
      .from("venue_payment_mode_requests")
      .select("id")
      .eq("venue_id", venueId)
      .eq("status", "pending")
      .maybeSingle(),
  ]);

  if (!settings) {
    return NextResponse.json(
      { error: "Configuración financiera no encontrada." },
      { status: 404 },
    );
  }

  const evaluation = evaluatePaymentModeChangeRequest(
    settings,
    requestedMode,
    Boolean(pendingReq),
  );
  if (!evaluation.allowed) {
    return NextResponse.json(
      { error: evaluation.reason ?? "Solicitud no permitida." },
      { status: 400 },
    );
  }

  // Inserta solicitud pendiente; trg_audit_payment_mode_requests audita automáticamente
  const { data: created, error } = await admin
    .from("venue_payment_mode_requests")
    .insert({
      venue_id: venueId,
      previous_mode: settings.active_mode,
      requested_mode: requestedMode,
      requested_by: guard.actor.profile.id,
      reason: body.reason?.trim() || null,
      status: "pending",
    })
    .select("*")
    .single();

  if (error || !created) {
    return NextResponse.json(
      { error: error?.message ?? "No se pudo registrar la solicitud." },
      { status: 400 },
    );
  }

  return NextResponse.json({ request: created }, { status: 201 });
}
