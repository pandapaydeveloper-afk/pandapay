import { MyQrWalletClient } from "@/components/client/MyQrWalletClient";
import { requireAuthenticatedActor } from "@/modules/auth/server";
import { getBuyerQrWalletItems } from "@/modules/qr/wallet";

export default async function MisQrPage() {
  const actor = await requireAuthenticatedActor("/login?next=/mis-qr");
  const initialItems = await getBuyerQrWalletItems(actor.profile.id);

  return (
    <MyQrWalletClient buyerId={actor.profile.id} initialItems={initialItems} />
  );
}
