import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import { requireVenueApiPermission } from "@/modules/auth/api-guards";

export async function POST(request: NextRequest) {
  let body: { venueId?: string; name?: string; sortOrder?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  const name = (body.name ?? "").trim();
  if (!venueId || name.length < 2) {
    return NextResponse.json(
      { error: "Nombre de categoría inválido." },
      { status: 400 },
    );
  }

  const guard = await requireVenueApiPermission(venueId, {
    requiredPermission: "products.manage",
  });
  if (!guard.ok) return guard.response;

  const admin = createSupabaseAdminClient();
  const { data: category, error } = await admin
    .from("product_categories")
    .insert({
      venue_id: venueId,
      name,
      sort_order: Number.isInteger(body.sortOrder) ? body.sortOrder : 0,
      is_active: true,
    })
    .select("*")
    .single();

  if (error || !category) {
    return NextResponse.json(
      { error: error?.message ?? "No se pudo crear la categoría." },
      { status: 400 },
    );
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: guard.membership.role,
    action: "product_category_created",
    entityType: "product_categories",
    entityId: category.id,
    afterData: { name },
  });

  return NextResponse.json({ category }, { status: 201 });
}
