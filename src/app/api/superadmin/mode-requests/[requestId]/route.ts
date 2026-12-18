import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSuperadminApi } from "@/modules/auth/api-guards";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ requestId: string }> },
) {
  const guard = await requireSuperadminApi();
  if (!guard.ok) return guard.response;

  const { requestId } = await context.params;
  let body: { decision?: "approved" | "rejected"; reviewNote?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  if (body.decision !== "approved" && body.decision !== "rejected") {
    return NextResponse.json(
      { error: "La decisión debe ser 'approved' o 'rejected'." },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("venue_payment_mode_requests")
    .select("*")
    .eq("id", requestId)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Solicitud no encontrada." }, { status: 404 });
  }
  if (existing.status !== "pending") {
    return NextResponse.json(
      { error: "La solicitud ya fue resuelta anteriormente." },
      { status: 409 },
    );
  }

  if (body.decision === "approved") {
    const { data: settings } = await admin
      .from("venue_payment_settings")
      .select("split_enabled, centralized_enabled")
      .eq("venue_id", existing.venue_id)
      .single();

    const targetEnabled =
      existing.requested_mode === "split"
        ? settings?.split_enabled
        : settings?.centralized_enabled;

    if (!targetEnabled) {
      return NextResponse.json(
        {
          error:
            "Habilitá primero esa modalidad para el boliche antes de aprobar el cambio.",
        },
        { status: 400 },
      );
    }
  }

  // El trigger trg_audit_payment_mode_requests actualiza active_mode al aprobar y audita automáticamente
  const { data: updated, error } = await admin
    .from("venue_payment_mode_requests")
    .update({
      status: body.decision,
      reviewed_by: guard.actor.profile.id,
      reviewed_at: new Date().toISOString(),
      review_note: body.reviewNote?.trim() || null,
    })
    .eq("id", requestId)
    .eq("status", "pending")
    .select("*")
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "No se pudo resolver la solicitud." },
      { status: 400 },
    );
  }

  return NextResponse.json({ request: updated });
}
