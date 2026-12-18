import { NextResponse, type NextRequest } from "next/server";
import { hasVenuePermission } from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import { requireVenueApiPermission } from "@/modules/auth/api-guards";

export async function POST(request: NextRequest) {
  let body: {
    venueId?: string;
    ticketTypeId?: string;
    name?: string;
    batchOrder?: number;
    priceCents?: number;
    stockTotal?: number;
    startsAt?: string;
    endsAt?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const venueId = (body.venueId ?? "").trim();
  const ticketTypeId = (body.ticketTypeId ?? "").trim();
  const name = (body.name ?? "").trim();

  if (
    !venueId ||
    !ticketTypeId ||
    name.length < 2 ||
    !Number.isInteger(body.batchOrder) ||
    (body.batchOrder ?? 0) < 1 ||
    !Number.isInteger(body.priceCents) ||
    (body.priceCents ?? -1) < 0 ||
    !Number.isInteger(body.stockTotal) ||
    (body.stockTotal ?? -1) < 0 ||
    !body.startsAt ||
    !body.endsAt
  ) {
    return NextResponse.json(
      { error: "Datos inválidos para la tanda de preventa." },
      { status: 400 },
    );
  }

  if (Date.parse(body.endsAt) <= Date.parse(body.startsAt)) {
    return NextResponse.json(
      { error: "La fecha de fin debe ser posterior a la de inicio." },
      { status: 400 },
    );
  }

  const guard = await requireVenueApiPermission(venueId);
  if (!guard.ok) return guard.response;

  const allowed =
    hasVenuePermission(guard.actor.security, venueId, "presales.manage") ||
    hasVenuePermission(guard.actor.security, venueId, "tickets.manage");

  if (!allowed) {
    return NextResponse.json(
      { error: "Requiere permiso presales.manage o tickets.manage." },
      { status: 403 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: ticketType } = await admin
    .from("ticket_types")
    .select("id, name, total_capacity")
    .eq("id", ticketTypeId)
    .eq("venue_id", venueId)
    .maybeSingle();

  if (!ticketType) {
    return NextResponse.json(
      { error: "Tipo de entrada no encontrado para este boliche." },
      { status: 404 },
    );
  }

  if ((body.stockTotal ?? 0) > (ticketType.total_capacity as number)) {
    return NextResponse.json(
      {
        error: `El stock de la tanda (${body.stockTotal}) no puede superar el cupo máximo de "${ticketType.name}" (${ticketType.total_capacity}).`,
      },
      { status: 400 },
    );
  }

  const { data: batch, error } = await admin
    .from("presale_batches")
    .insert({
      venue_id: venueId,
      ticket_type_id: ticketTypeId,
      name,
      batch_order: body.batchOrder,
      price_cents: body.priceCents,
      stock_total: body.stockTotal,
      starts_at: new Date(body.startsAt).toISOString(),
      ends_at: new Date(body.endsAt).toISOString(),
      is_active: true,
    })
    .select("*")
    .single();

  if (error || !batch) {
    return NextResponse.json(
      { error: error?.message ?? "No se pudo crear la tanda de preventa." },
      { status: 400 },
    );
  }

  await recordAuditLog({
    venueId,
    actorProfileId: guard.actor.profile.id,
    actorRole: guard.membership.role,
    action: "presale_batch_created",
    entityType: "presale_batches",
    entityId: batch.id,
    afterData: {
      ticket_type_id: ticketTypeId,
      name,
      price_cents: body.priceCents,
      stock_total: body.stockTotal,
    },
  });

  return NextResponse.json({ batch }, { status: 201 });
}
