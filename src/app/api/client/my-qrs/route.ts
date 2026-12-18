import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/modules/auth/server";
import { getBuyerQrWalletItems } from "@/modules/qr/wallet";

export type { WalletQrPassItem } from "@/modules/qr/wallet";

export async function GET() {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const items = await getBuyerQrWalletItems(actor.profile.id);
  return NextResponse.json({
    buyerId: actor.profile.id,
    items,
  });
}
