import { MyQrWalletClient } from "@/components/client/MyQrWalletClient";
import { requireAuthenticatedActor } from "@/modules/auth/server";
import { syncRecentPendingBuyerOrders } from "@/modules/payments/confirm-order";
import { getBuyerQrWalletItems } from "@/modules/qr/wallet";

export default async function MisQrPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const actor = await requireAuthenticatedActor("/login?next=/mis-qr");
  const { tab } = await searchParams;

  await syncRecentPendingBuyerOrders(actor.profile.id);
  const initialItems = await getBuyerQrWalletItems(actor.profile.id);

  const initialTab =
    tab === "consumption" || tab === "ticket" ? tab : undefined;

  return (
    <MyQrWalletClient
      buyerId={actor.profile.id}
      initialItems={initialItems}
      initialTab={initialTab}
    />
  );
}
