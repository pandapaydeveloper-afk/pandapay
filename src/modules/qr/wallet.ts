import "server-only";
import QRCode from "qrcode";
import { deriveDeterministicQrToken } from "@/lib/security/qr-token";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { QrPassStatus, QrPassType } from "@/types/domain";

export interface WalletQrPassItem {
  id: string;
  orderId: string;
  venueId: string;
  venueName: string;
  passType: QrPassType;
  label: string;
  eventDate: string | null;
  entryWindow: string | null;
  status: QrPassStatus;
  usedAt: string | null;
  qrDataUrl: string;
}

/**
 * Construye la billetera de QR individuales de un comprador con imágenes QR generadas localmente
 * (sin depender de APIs externas) para visualización inmediata y caché offline en PWA.
 */
export async function getBuyerQrWalletItems(
  buyerId: string,
): Promise<WalletQrPassItem[]> {
  const admin = createSupabaseAdminClient();
  const { data: passes, error } = await admin
    .from("qr_passes")
    .select(
      "id, order_id, order_item_id, venue_id, pass_type, unit_index, label_snapshot, event_date_snapshot, entry_window_snapshot, status, used_at, venues(name)",
    )
    .eq("buyer_id", buyerId)
    .order("created_at", { ascending: false });

  if (error || !passes || passes.length === 0) {
    return [];
  }

  return Promise.all(
    passes.map(async (row) => {
      const { rawToken } = deriveDeterministicQrToken({
        qrPassId: row.id as string,
        orderItemId: row.order_item_id as string,
        unitIndex: row.unit_index as number,
      });

      const qrDataUrl = await QRCode.toDataURL(rawToken, {
        width: 280,
        margin: 1,
        color: { dark: "#0B0A10", light: "#FFFFFF" },
        errorCorrectionLevel: "M",
      });

      const venueObj = row.venues as unknown as { name?: string } | null;

      return {
        id: row.id as string,
        orderId: row.order_id as string,
        venueId: row.venue_id as string,
        venueName: venueObj?.name ?? "Boliche",
        passType: row.pass_type as QrPassType,
        label: row.label_snapshot as string,
        eventDate: (row.event_date_snapshot as string | null) ?? null,
        entryWindow: (row.entry_window_snapshot as string | null) ?? null,
        status: row.status as QrPassStatus,
        usedAt: (row.used_at as string | null) ?? null,
        qrDataUrl,
      };
    }),
  );
}
