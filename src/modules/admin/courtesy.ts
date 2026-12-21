import "server-only";
import { randomUUID } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/modules/audit/service";
import { confirmZeroCostOrder } from "@/modules/payments/confirm-order";
import { formatTimeArs } from "@/lib/date/format";
import { computeTierRemainingCapacity } from "@/modules/ticketing/tier-capacity";
import type { VenueRole } from "@/types/domain";

export interface CourtesyRecipient {
  id: string;
  fullName: string | null;
  email: string | null;
  dni: string | null;
}

/**
 * Busca un usuario cliente activo en PandaPay por email o DNI normalizado.
 */
export async function findCourtesyRecipient(
  rawIdentifier: string,
): Promise<{ ok: true; recipient: CourtesyRecipient } | { ok: false; error: string }> {
  const clean = rawIdentifier.trim();
  if (!clean) {
    return { ok: false, error: "Ingresá el email o DNI del destinatario." };
  }

  const admin = createSupabaseAdminClient();
  const isEmail = clean.includes("@");

  if (isEmail) {
    const { data } = await admin
      .from("profiles")
      .select("id, full_name, email, dni, is_active")
      .eq("email", clean.toLowerCase())
      .eq("is_active", true)
      .maybeSingle();

    if (!data) {
      return {
        ok: false,
        error: `No encontramos un usuario activo registrado con el email ${clean.toLowerCase()}.`,
      };
    }

    return {
      ok: true,
      recipient: {
        id: data.id as string,
        fullName: (data.full_name as string | null) ?? null,
        email: (data.email as string | null) ?? null,
        dni: (data.dni as string | null) ?? null,
      },
    };
  }

  const digits = clean.replace(/\D/g, "");
  if (!/^[0-9]{7,9}$/.test(digits)) {
    return {
      ok: false,
      error: "Ingresá un email válido o un DNI numérico de 7 a 9 dígitos.",
    };
  }

  const { data } = await admin
    .from("profiles")
    .select("id, full_name, email, dni, is_active")
    .eq("dni", digits)
    .eq("is_active", true)
    .maybeSingle();

  if (!data) {
    return {
      ok: false,
      error: `No encontramos un usuario activo registrado con DNI ${digits}.`,
    };
  }

  return {
    ok: true,
    recipient: {
      id: data.id as string,
      fullName: (data.full_name as string | null) ?? null,
      email: (data.email as string | null) ?? null,
      dni: (data.dni as string | null) ?? null,
    },
  };
}

export async function grantVenueCourtesyFreePasses(params: {
  venueId: string;
  actorProfileId: string;
  actorRole: VenueRole;
  recipientIdentifier: string;
  itemType: "ticket" | "product";
  itemRefId: string;
  quantity: number;
  reason?: string | null;
}): Promise<
  | {
      ok: true;
      orderId: string;
      qrCount: number;
      recipient: CourtesyRecipient;
      itemLabel: string;
      itemType: "ticket" | "product";
      quantity: number;
    }
  | { ok: false; error: string; status: number }
> {
  if (
    !Number.isInteger(params.quantity) ||
    params.quantity < 1 ||
    params.quantity > 20
  ) {
    return {
      ok: false,
      error: "La cantidad por entrega FREE debe ser entre 1 y 20 unidades.",
      status: 400,
    };
  }

  const found = await findCourtesyRecipient(params.recipientIdentifier);
  if (!found.ok) {
    return { ok: false, error: found.error, status: 404 };
  }

  const admin = createSupabaseAdminClient();
  const { data: paySettings } = await admin
    .from("venue_payment_settings")
    .select("payment_mode")
    .eq("venue_id", params.venueId)
    .maybeSingle();

  const paymentMode =
    paySettings?.payment_mode === "split" ? "split" : "centralized";

  let snapshotName = "";
  let regularUnitPriceCents = 0;
  let eventDateSnapshot: string | null = null;
  let entryWindowSnapshot: string | null = null;

  if (params.itemType === "product") {
    const { data: product } = await admin
      .from("products")
      .select("id, name, price_cents, is_available")
      .eq("id", params.itemRefId)
      .eq("venue_id", params.venueId)
      .maybeSingle();

    if (!product || !product.is_available) {
      return {
        ok: false,
        error: "La consumición no existe o está deshabilitada en este boliche.",
        status: 404,
      };
    }

    snapshotName = `[FREE] ${product.name as string}`;
    regularUnitPriceCents = Number(product.price_cents ?? 0);
  } else {
    const { data: batch } = await admin
      .from("presale_batches")
      .select(
        "id, name, price_cents, stock_total, stock_reserved, stock_sold, is_active, ticket_type_id",
      )
      .eq("id", params.itemRefId)
      .eq("venue_id", params.venueId)
      .maybeSingle();

    if (!batch || !batch.is_active) {
      return {
        ok: false,
        error: "La tanda de entrada no existe o está inactiva en este boliche.",
        status: 404,
      };
    }

    const availableBatch =
      Number(batch.stock_total) -
      Number(batch.stock_reserved) -
      Number(batch.stock_sold);
    if (availableBatch < params.quantity) {
      return {
        ok: false,
        error: `Stock insuficiente en la tanda seleccionada (disponible: ${Math.max(0, availableBatch)}).`,
        status: 400,
      };
    }

    const [{ data: ticketType }, { data: tierBatches }] = await Promise.all([
      admin
        .from("ticket_types")
        .select(
          "id, name, total_capacity, entry_valid_from, entry_valid_until, event_id, events!inner(title, event_date)",
        )
        .eq("id", batch.ticket_type_id as string)
        .eq("venue_id", params.venueId)
        .maybeSingle(),
      admin
        .from("presale_batches")
        .select("stock_reserved, stock_sold")
        .eq("ticket_type_id", batch.ticket_type_id as string),
    ]);

    if (!ticketType) {
      return {
        ok: false,
        error: "Tipo de entrada no encontrado para este boliche.",
        status: 404,
      };
    }

    const tierRemaining = computeTierRemainingCapacity(
      Number(ticketType.total_capacity ?? 0),
      (tierBatches ?? []).map((b) => ({
        stock_reserved: Number(b.stock_reserved ?? 0),
        stock_sold: Number(b.stock_sold ?? 0),
      })),
    );
    if (tierRemaining < params.quantity) {
      return {
        ok: false,
        error: `Cupo máximo alcanzado para "${ticketType.name}" (restante: ${tierRemaining}).`,
        status: 400,
      };
    }

    const evRel = ticketType.events as
      | { title?: string; event_date?: string }
      | Array<{ title?: string; event_date?: string }>
      | null;
    const evObj = Array.isArray(evRel) ? evRel[0] : evRel;

    eventDateSnapshot = evObj?.event_date ?? null;
    entryWindowSnapshot = `${formatTimeArs(ticketType.entry_valid_from as string)}-${formatTimeArs(ticketType.entry_valid_until as string)}`;
    snapshotName = `[FREE] ${evObj?.title ? `${evObj.title} • ` : ""}${ticketType.name as string} (${batch.name as string})`;
    regularUnitPriceCents = Number(batch.price_cents ?? 0);
  }

  const orderId = randomUUID();
  const cleanReason = params.reason?.trim() || null;

  // Insertamos en estado 'expired' para que confirm_order_payment_and_emit_qrs valide el cupo
  // y sume stock_sold de forma atómica con FOR UPDATE al emitir los QRs.
  const { error: orderErr } = await admin.from("orders").insert({
    id: orderId,
    venue_id: params.venueId,
    buyer_id: found.recipient.id,
    status: "expired",
    gross_amount_cents: 0,
    payment_mode_snapshot: paymentMode,
    idempotency_key: `free-admin-${orderId}`,
    expires_at: new Date().toISOString(),
  });

  if (orderErr) {
    return {
      ok: false,
      error: orderErr.message ?? "No se pudo crear la orden FREE.",
      status: 400,
    };
  }

  const { error: itemErr } = await admin.from("order_items").insert({
    order_id: orderId,
    venue_id: params.venueId,
    item_type: params.itemType,
    item_ref_id: params.itemRefId,
    snapshot_name: snapshotName,
    unit_price_cents: 0,
    regular_unit_price_cents: regularUnitPriceCents,
    discount_percent: 100,
    quantity_purchased: params.quantity,
    event_date_snapshot: eventDateSnapshot,
    entry_window_snapshot: entryWindowSnapshot,
  });

  if (itemErr) {
    await admin.from("orders").delete().eq("id", orderId);
    return {
      ok: false,
      error: itemErr.message ?? "No se pudo registrar el detalle FREE.",
      status: 400,
    };
  }

  const confirmed = await confirmZeroCostOrder({
    orderId,
    paymentReferenceId: `courtesy-${orderId}`,
    rawSnapshot: {
      courtesy: true,
      granted_by: params.actorProfileId,
      granted_role: params.actorRole,
      reason: cleanReason,
    },
  });

  if (!confirmed.ok) {
    await admin.from("orders").delete().eq("id", orderId);
    return {
      ok: false,
      error: confirmed.error ?? "No se pudieron emitir los pases FREE.",
      status: 400,
    };
  }

  await recordAuditLog({
    venueId: params.venueId,
    actorProfileId: params.actorProfileId,
    actorRole: params.actorRole,
    action: "courtesy_free_granted",
    entityType: "orders",
    entityId: orderId,
    afterData: {
      buyer_id: found.recipient.id,
      buyer_email: found.recipient.email,
      buyer_name: found.recipient.fullName,
      buyer_dni: found.recipient.dni,
      item_type: params.itemType,
      item_ref_id: params.itemRefId,
      item_label: snapshotName,
      quantity: params.quantity,
      reason: cleanReason,
      qr_count: confirmed.qrCount ?? params.quantity,
    },
  });

  return {
    ok: true,
    orderId,
    qrCount: confirmed.qrCount ?? params.quantity,
    recipient: found.recipient,
    itemLabel: snapshotName,
    itemType: params.itemType,
    quantity: params.quantity,
  };
}
