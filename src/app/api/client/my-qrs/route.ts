import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedActor } from "@/modules/auth/server";
import { syncRecentPendingBuyerOrders } from "@/modules/payments/confirm-order";
import {
  getAvailableQrCount,
  getBuyerQrWalletItems,
} from "@/modules/qr/wallet";

export type { WalletQrPassItem } from "@/modules/qr/wallet";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const venueIdParam = request.nextUrl.searchParams.get("venueId")?.trim() ?? "";
  const venueId = UUID_REGEX.test(venueIdParam) ? venueIdParam : undefined;

  await syncRecentPendingBuyerOrders(actor.profile.id);
  const [items, availableCount] = await Promise.all([
    getBuyerQrWalletItems(actor.profile.id, venueId ? { venueId } : undefined),
    getAvailableQrCount(actor.profile.id),
  ]);

  return NextResponse.json({
    buyerId: actor.profile.id,
    availableCount,
    items,
  });
}
