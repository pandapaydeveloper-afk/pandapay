import { NextResponse, type NextRequest } from "next/server";
import { hasVenuePermission } from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { grantVenueCourtesyFreePasses } from "@/modules/admin/courtesy";
import { requireVenueApiPermission } from "@/modules/auth/api-guards";

export async function GET(request: NextRequest) {
  const venueId = request.nextUrl.searchParams.get("venueId")?.trim() ?? "";
  if (!venueId) {
    return NextResponse.json({ error: "Falta venueId." }, { status: 400 });
  }

  const guard = await requireVenueApiPermission(venueId);
  if (!guard.ok) return guard.response;

  const allowed =
    hasVenuePermission(guard.actor.security, venueId, "tickets.manage") ||
    hasVenuePermission(guard.actor.security, venueId, "presales.manage") ||
    hasVenuePermission(guard.actor.security, venueId, "products.manage") ||
    hasVenuePermission(guard.actor.security, venueId, "prices.edit");

  if (!allowed) {
    return NextResponse.json(
      { error: "Sin permisos para consultar cortesías del boliche." },
      { status: 403 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("audit_logs")
    .select("id, entity_id, after_data, created_at")
    .eq("venue_id", venueId)
    .eq("action", "courtesy_free_granted")
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ history: data ?? [] });
}

export async function POST(request: NextRequest) {
  let body: {
    venueId?: string;
    recipientIdentifier?: string;
    itemType?: "ticket" | "product";
    itemRefId?: string;
    quantity?: number;
    reason?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  const itemType = body.itemType;
  const itemRefId = (body.itemRefId ?? "").trim();
  const recipientIdentifier = (body.recipientIdentifier ?? "").trim();

  if (
    !venueId ||
    (itemType !== "ticket" && itemType !== "product") ||
    !itemRefId ||
    !recipientIdentifier
  ) {
    return NextResponse.json(
      {
        error:
          "Faltan datos obligatorios (venueId, destinatario, tipo e ítem).",
      },
      { status: 400 },
    );
  }

  const guard = await requireVenueApiPermission(venueId);
  if (!guard.ok) return guard.response;

  const canGrant =
    itemType === "ticket"
      ? hasVenuePermission(guard.actor.security, venueId, "tickets.manage") ||
        hasVenuePermission(guard.actor.security, venueId, "presales.manage")
      : hasVenuePermission(guard.actor.security, venueId, "products.manage") ||
        hasVenuePermission(guard.actor.security, venueId, "prices.edit");

  if (!canGrant) {
    return NextResponse.json(
      {
        error:
          itemType === "ticket"
            ? "No tenés permiso para dar entradas FREE."
            : "No tenés permiso para dar consumiciones FREE.",
      },
      { status: 403 },
    );
  }

  const granted = await grantVenueCourtesyFreePasses({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: guard.membership.role,
    recipientIdentifier,
    itemType,
    itemRefId,
    quantity: Number(body.quantity ?? 1),
    reason: body.reason ?? null,
  });

  if (!granted.ok) {
    return NextResponse.json(
      { error: granted.error },
      { status: granted.status },
    );
  }

  return NextResponse.json(granted, { status: 201 });
}
