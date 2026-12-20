import "server-only";
import QRCode from "qrcode";
import { cache } from "react";
import { deriveDeterministicQrToken } from "@/lib/security/qr-token";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  computeTicketUnlockAt,
  isTicketQrUnlocked,
} from "@/modules/ticketing/tier-capacity";
import type { QrPassStatus, QrPassType } from "@/types/domain";

export interface WalletQrPassItem {
  id: string;
  orderId: string;
  venueId: string;
  venueName: string;
  venueSlug: string | null;
  passType: QrPassType;
  label: string;
  pickupPin: string | null;
  imageUrl: string | null;
  eventDate: string | null;
  entryWindow: string | null;
  status: QrPassStatus;
  usedAt: string | null;
  qrLocked: boolean;
  unlocksAt: string | null;
  qrDataUrl: string | null;
}

/**
 * Devuelve la cantidad total de QRs disponibles o en preparación del usuario.
 */
export const getAvailableQrCount = cache(
  async (buyerId: string): Promise<number> => {
    const admin = createSupabaseAdminClient();
    const { count, error } = await admin
      .from("qr_passes")
      .select("id", { count: "exact", head: true })
      .eq("buyer_id", buyerId)
      .in("status", ["active", "preparing"]);

    if (error || typeof count !== "number") {
      return 0;
    }
    return count;
  },
);

/**
 * Construye la billetera de QR individuales de un comprador con imágenes del producto/boliche
 * y QR generados localmente (sin depender de APIs externas) para caché offline en PWA.
 */
export async function getBuyerQrWalletItems(
  buyerId: string,
  filters?: string | { orderId?: string; venueId?: string },
): Promise<WalletQrPassItem[]> {
  const normalizedFilters =
    typeof filters === "string" ? { orderId: filters } : (filters ?? {});

  const admin = createSupabaseAdminClient();
  let query = admin
    .from("qr_passes")
    .select(
      "id, order_id, order_item_id, venue_id, pass_type, unit_index, label_snapshot, pickup_pin, event_date_snapshot, entry_window_snapshot, status, used_at",
    )
    .eq("buyer_id", buyerId)
    .order("created_at", { ascending: false });

  if (normalizedFilters.orderId) {
    query = query.eq("order_id", normalizedFilters.orderId);
  }
  if (normalizedFilters.venueId) {
    query = query.eq("venue_id", normalizedFilters.venueId);
  }

  const { data: passes, error } = await query;

  if (error || !passes || passes.length === 0) {
    return [];
  }

  const venueIds = Array.from(
    new Set(passes.map((row) => row.venue_id as string)),
  );
  const orderItemIds = Array.from(
    new Set(passes.map((row) => row.order_item_id as string)),
  );

  const [{ data: venuesData }, { data: orderItemsData }] = await Promise.all([
    admin
      .from("venues")
      .select("id, name, slug, logo_url, cover_url")
      .in("id", venueIds),
    admin
      .from("order_items")
      .select("id, item_type, item_ref_id")
      .in("id", orderItemIds),
  ]);

  const venueById = new Map<
    string,
    {
      name: string;
      slug: string | null;
      logoUrl: string | null;
      coverUrl: string | null;
    }
  >(
    (venuesData ?? []).map((v) => [
      v.id as string,
      {
        name: v.name as string,
        slug: (v.slug as string | null) ?? null,
        logoUrl: (v.logo_url as string | null) ?? null,
        coverUrl: (v.cover_url as string | null) ?? null,
      },
    ]),
  );

  const orderItemRefById = new Map<
    string,
    { itemType: string; itemRefId: string }
  >(
    (orderItemsData ?? []).map((oi) => [
      oi.id as string,
      {
        itemType: oi.item_type as string,
        itemRefId: oi.item_ref_id as string,
      },
    ]),
  );

  const productIds = Array.from(
    new Set(
      (orderItemsData ?? [])
        .filter((oi) => oi.item_type === "product")
        .map((oi) => oi.item_ref_id as string),
    ),
  );

  const ticketBatchIds = Array.from(
    new Set(
      (orderItemsData ?? [])
        .filter((oi) => oi.item_type === "ticket")
        .map((oi) => oi.item_ref_id as string),
    ),
  );

  const [{ data: productsData }, { data: batchesData }] = await Promise.all([
    productIds.length
      ? admin.from("products").select("id, image_url").in("id", productIds)
      : Promise.resolve({ data: [] }),
    ticketBatchIds.length
      ? admin
          .from("presale_batches")
          .select("id, ticket_types!inner(events!inner(doors_open_at))")
          .in("id", ticketBatchIds)
      : Promise.resolve({ data: [] }),
  ]);

  const doorsOpenByBatchId = new Map<string, string>();
  for (const b of batchesData ?? []) {
    const ttRel = b.ticket_types as
      | { events?: { doors_open_at?: string } | Array<{ doors_open_at?: string }> }
      | Array<{ events?: { doors_open_at?: string } }>
      | null;
    const ttObj = Array.isArray(ttRel) ? ttRel[0] : ttRel;
    const evObj = Array.isArray(ttObj?.events)
      ? ttObj?.events[0]
      : ttObj?.events;
    if (evObj?.doors_open_at) {
      doorsOpenByBatchId.set(b.id as string, evObj.doors_open_at);
    }
  }

  const productImageById = new Map<string, string | null>(
    (productsData ?? []).map((p) => [
      p.id as string,
      (p.image_url as string | null) ?? null,
    ]),
  );

  return Promise.all(
    passes.map(async (row) => {
      const venueId = row.venue_id as string;
      const venueInfo = venueById.get(venueId);
      const itemRef = orderItemRefById.get(row.order_item_id as string);
      const passType = row.pass_type as QrPassType;

      const doorsOpenAt =
        passType === "ticket" && itemRef?.itemRefId
          ? (doorsOpenByBatchId.get(itemRef.itemRefId) ?? null)
          : null;
      const unlockAtDate = doorsOpenAt ? computeTicketUnlockAt(doorsOpenAt) : null;
      const qrLocked =
        passType === "ticket" &&
        row.status === "active" &&
        doorsOpenAt !== null &&
        !isTicketQrUnlocked(doorsOpenAt);

      let qrDataUrl: string | null = null;
      if (!qrLocked) {
        const { rawToken } = deriveDeterministicQrToken({
          qrPassId: row.id as string,
          orderItemId: row.order_item_id as string,
          unitIndex: row.unit_index as number,
        });

        qrDataUrl = await QRCode.toDataURL(rawToken, {
          width: 280,
          margin: 1,
          color: { dark: "#0B0A10", light: "#FFFFFF" },
          errorCorrectionLevel: "M",
        });
      }

      const productImg =
        itemRef?.itemType === "product"
          ? (productImageById.get(itemRef.itemRefId) ?? null)
          : null;
      const fallbackVenueImg =
        venueInfo?.logoUrl ?? venueInfo?.coverUrl ?? null;

      return {
        id: row.id as string,
        orderId: row.order_id as string,
        venueId,
        venueName: venueInfo?.name ?? "Boliche",
        venueSlug: venueInfo?.slug ?? null,
        passType,
        label: row.label_snapshot as string,
        pickupPin: (row.pickup_pin as string | null) ?? null,
        imageUrl: productImg ?? fallbackVenueImg,
        eventDate: (row.event_date_snapshot as string | null) ?? null,
        entryWindow: (row.entry_window_snapshot as string | null) ?? null,
        status: row.status as QrPassStatus,
        usedAt: (row.used_at as string | null) ?? null,
        qrLocked,
        unlocksAt: unlockAtDate ? unlockAtDate.toISOString() : null,
        qrDataUrl,
      };
    }),
  );
}
