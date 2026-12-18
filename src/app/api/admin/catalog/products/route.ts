import { NextResponse, type NextRequest } from "next/server";
import { hasVenuePermission } from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import { requireVenueApiPermission } from "@/modules/auth/api-guards";

export async function POST(request: NextRequest) {
  let body: {
    venueId?: string;
    categoryId?: string | null;
    name?: string;
    description?: string | null;
    imageUrl?: string | null;
    priceCents?: number;
    sortOrder?: number;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  const name = (body.name ?? "").trim();
  const priceCents = body.priceCents;

  if (
    !venueId ||
    name.length < 2 ||
    !Number.isInteger(priceCents) ||
    (priceCents ?? -1) < 0
  ) {
    return NextResponse.json(
      { error: "Datos de producto o precio inválidos." },
      { status: 400 },
    );
  }

  const guard = await requireVenueApiPermission(venueId, {
    requiredPermission: "products.manage",
  });
  if (!guard.ok) return guard.response;

  const admin = createSupabaseAdminClient();
  const { data: product, error } = await admin
    .from("products")
    .insert({
      venue_id: venueId,
      category_id: body.categoryId || null,
      name,
      description: body.description?.trim() || null,
      image_url: body.imageUrl?.trim() || null,
      price_cents: priceCents,
      is_available: true,
      sort_order: Number.isInteger(body.sortOrder) ? body.sortOrder : 0,
    })
    .select("*")
    .single();

  if (error || !product) {
    return NextResponse.json(
      { error: error?.message ?? "No se pudo crear el producto." },
      { status: 400 },
    );
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: guard.membership.role,
    action: "product_created",
    entityType: "products",
    entityId: product.id,
    afterData: { name, price_cents: priceCents },
  });

  return NextResponse.json({ product }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  let body: {
    venueId?: string;
    productId?: string;
    categoryId?: string | null;
    name?: string;
    description?: string | null;
    imageUrl?: string | null;
    priceCents?: number;
    isAvailable?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  const productId = (body.productId ?? "").trim();
  if (!venueId || !productId) {
    return NextResponse.json(
      { error: "Faltan venueId o productId." },
      { status: 400 },
    );
  }

  const guard = await requireVenueApiPermission(venueId);
  if (!guard.ok) return guard.response;

  const canManageProducts = hasVenuePermission(
    guard.actor.security,
    venueId,
    "products.manage",
  );
  const canEditPrices = hasVenuePermission(
    guard.actor.security,
    venueId,
    "prices.edit",
  );

  const touchesProductStructure =
    body.name !== undefined ||
    body.description !== undefined ||
    body.categoryId !== undefined ||
    body.imageUrl !== undefined ||
    body.isAvailable !== undefined;

  if (touchesProductStructure && !canManageProducts) {
    return NextResponse.json(
      { error: "Requiere permiso products.manage para modificar el producto." },
      { status: 403 },
    );
  }

  if (body.priceCents !== undefined && !canEditPrices && !canManageProducts) {
    return NextResponse.json(
      { error: "Requiere permiso prices.edit o products.manage." },
      { status: 403 },
    );
  }

  if (!touchesProductStructure && body.priceCents === undefined) {
    return NextResponse.json({ error: "Nada para actualizar." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: before } = await admin
    .from("products")
    .select("*")
    .eq("id", productId)
    .eq("venue_id", venueId)
    .maybeSingle();

  if (!before) {
    return NextResponse.json(
      { error: "Producto no encontrado en este boliche." },
      { status: 404 },
    );
  }

  const updates: Record<string, unknown> = {};
  if (body.name !== undefined) updates.name = body.name.trim();
  if (body.description !== undefined)
    updates.description = body.description?.trim() || null;
  if (body.categoryId !== undefined) updates.category_id = body.categoryId || null;
  if (body.imageUrl !== undefined)
    updates.image_url = body.imageUrl?.trim() || null;
  if (body.isAvailable !== undefined) updates.is_available = body.isAvailable;
  if (body.priceCents !== undefined) {
    if (!Number.isInteger(body.priceCents) || body.priceCents < 0) {
      return NextResponse.json({ error: "Precio inválido." }, { status: 400 });
    }
    updates.price_cents = body.priceCents;
  }

  const { data: product, error } = await admin
    .from("products")
    .update(updates)
    .eq("id", productId)
    .eq("venue_id", venueId)
    .select("*")
    .single();

  if (error || !product) {
    return NextResponse.json(
      { error: error?.message ?? "No se pudo actualizar." },
      { status: 400 },
    );
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: guard.membership.role,
    action:
      body.priceCents !== undefined && !touchesProductStructure
        ? "product_price_updated"
        : "product_updated",
    entityType: "products",
    entityId: productId,
    beforeData: {
      name: before.name,
      price_cents: before.price_cents,
      is_available: before.is_available,
    },
    afterData: updates,
  });

  return NextResponse.json({ product });
}

export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const venueId = (searchParams.get("venueId") ?? "").trim();
  const productId = (searchParams.get("productId") ?? "").trim();
  if (!venueId || !productId) {
    return NextResponse.json(
      { error: "Faltan venueId o productId." },
      { status: 400 },
    );
  }

  const guard = await requireVenueApiPermission(venueId, {
    requiredPermission: "products.manage",
  });
  if (!guard.ok) return guard.response;

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("products")
    .delete()
    .eq("id", productId)
    .eq("venue_id", venueId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: guard.membership.role,
    action: "product_deleted",
    entityType: "products",
    entityId: productId,
  });

  return NextResponse.json({ ok: true });
}
