import { NextResponse, type NextRequest } from "next/server";
import { hasVenuePermission } from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import { requireVenueApiPermission } from "@/modules/auth/api-guards";

function hasPresalePermission(
  guard: Extract<Awaited<ReturnType<typeof requireVenueApiPermission>>, { ok: true }>,
  venueId: string,
): boolean {
  return (
    guard.isSuperadminOverride ||
    guard.membership.role === "owner" ||
    hasVenuePermission(guard.actor.security, venueId, "presales.manage") ||
    hasVenuePermission(guard.actor.security, venueId, "products.manage") ||
    hasVenuePermission(guard.actor.security, venueId, "prices.edit")
  );
}

export async function GET(request: NextRequest) {
  const venueId = request.nextUrl.searchParams.get("venueId")?.trim() ?? "";
  const guard = await requireVenueApiPermission(venueId);
  if (!guard.ok) return guard.response;
  if (!hasPresalePermission(guard, venueId)) {
    return NextResponse.json({ error: "Sin permisos." }, { status: 403 });
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("product_presales")
    .select("*")
    .eq("venue_id", venueId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ presales: data ?? [] });
}

export async function POST(request: NextRequest) {
  let body: {
    venueId?: string;
    productId?: string;
    title?: string | null;
    discountPercent?: number;
    startsAt?: string;
    endsAt?: string;
    maxUnits?: number | null;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  const productId = (body.productId ?? "").trim();
  const discountPercent = Number(body.discountPercent ?? 0);
  const maxUnits =
    body.maxUnits === null || body.maxUnits === undefined
      ? null
      : Number(body.maxUnits);

  if (
    !venueId ||
    !productId ||
    !Number.isInteger(discountPercent) ||
    discountPercent < 1 ||
    discountPercent > 95 ||
    !body.startsAt ||
    !body.endsAt
  ) {
    return NextResponse.json(
      {
        error:
          "Completá producto, porcentaje de descuento (1% a 95%) y ventana de vigencia.",
      },
      { status: 400 },
    );
  }

  if (maxUnits !== null && (!Number.isInteger(maxUnits) || maxUnits <= 0)) {
    return NextResponse.json(
      { error: "El límite opcional de unidades debe ser un entero mayor a 0." },
      { status: 400 },
    );
  }

  const startMs = Date.parse(body.startsAt);
  const endMs = Date.parse(body.endsAt);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return NextResponse.json(
      { error: "La fecha de cierre (cutoff) debe ser posterior al inicio." },
      { status: 400 },
    );
  }

  const guard = await requireVenueApiPermission(venueId);
  if (!guard.ok) return guard.response;
  if (!hasPresalePermission(guard, venueId)) {
    return NextResponse.json(
      { error: "Requiere permiso presales.manage, products.manage o prices.edit." },
      { status: 403 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: product } = await admin
    .from("products")
    .select("id, name")
    .eq("id", productId)
    .eq("venue_id", venueId)
    .maybeSingle();

  if (!product) {
    return NextResponse.json(
      { error: "La consumición seleccionada no pertenece a este boliche." },
      { status: 404 },
    );
  }

  const { data: presale, error } = await admin
    .from("product_presales")
    .insert({
      venue_id: venueId,
      product_id: productId,
      title: body.title?.trim() || null,
      discount_percent: discountPercent,
      starts_at: new Date(startMs).toISOString(),
      ends_at: new Date(endMs).toISOString(),
      max_units: maxUnits,
      is_active: true,
    })
    .select("*")
    .single();

  if (error || !presale) {
    return NextResponse.json(
      { error: error?.message ?? "No se pudo crear la preventa." },
      { status: 400 },
    );
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: guard.membership.role,
    action: "product_presale_created",
    entityType: "product_presales",
    entityId: presale.id,
    afterData: {
      product_id: productId,
      product_name: product.name,
      discount_percent: discountPercent,
      max_units: maxUnits,
    },
  });

  return NextResponse.json({ presale }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  let body: {
    venueId?: string;
    presaleId?: string;
    isActive?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  const presaleId = (body.presaleId ?? "").trim();
  if (!venueId || !presaleId || typeof body.isActive !== "boolean") {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }

  const guard = await requireVenueApiPermission(venueId);
  if (!guard.ok) return guard.response;
  if (!hasPresalePermission(guard, venueId)) {
    return NextResponse.json({ error: "Sin permisos." }, { status: 403 });
  }

  const admin = createSupabaseAdminClient();
  const { data: updated, error } = await admin
    .from("product_presales")
    .update({ is_active: body.isActive })
    .eq("id", presaleId)
    .eq("venue_id", venueId)
    .select("*")
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "No se pudo actualizar la preventa." },
      { status: 400 },
    );
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: guard.membership.role,
    action: "product_presale_toggled",
    entityType: "product_presales",
    entityId: presaleId,
    afterData: { is_active: body.isActive },
  });

  return NextResponse.json({ presale: updated });
}

export async function DELETE(request: NextRequest) {
  const venueId = request.nextUrl.searchParams.get("venueId")?.trim() ?? "";
  const presaleId = request.nextUrl.searchParams.get("presaleId")?.trim() ?? "";
  if (!venueId || !presaleId) {
    return NextResponse.json({ error: "Parámetros inválidos." }, { status: 400 });
  }

  const guard = await requireVenueApiPermission(venueId);
  if (!guard.ok) return guard.response;
  if (!hasPresalePermission(guard, venueId)) {
    return NextResponse.json({ error: "Sin permisos." }, { status: 403 });
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("product_presales")
    .delete()
    .eq("id", presaleId)
    .eq("venue_id", venueId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: guard.membership.role,
    action: "product_presale_deleted",
    entityType: "product_presales",
    entityId: presaleId,
  });

  return NextResponse.json({ ok: true });
}
