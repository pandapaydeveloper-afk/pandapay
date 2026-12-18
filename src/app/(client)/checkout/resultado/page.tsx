import Link from "next/link";
import { CheckoutPassesPreview } from "@/components/client/CheckoutPassesPreview";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PaymentStatusCard } from "@/components/ui/SystemStates";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedActor } from "@/modules/auth/server";
import { syncPendingOrderWithMercadoPago } from "@/modules/payments/confirm-order";
import { getBuyerQrWalletItems } from "@/modules/qr/wallet";
import { formatMoneyArsFromCents } from "@/modules/ticketing/recurrence";

export default async function CheckoutResultPage({
  searchParams,
}: {
  searchParams: Promise<{
    orderId?: string;
    status?: string;
    payment_id?: string;
    collection_id?: string;
    collection_status?: string;
  }>;
}) {
  const params = await searchParams;
  const orderId = params.orderId?.trim();
  const paymentHint = params.payment_id ?? params.collection_id ?? null;

  const loginReturnUrl = orderId
    ? `/login?next=${encodeURIComponent(`/checkout/resultado?orderId=${orderId}`)}`
    : "/login";

  const actor = await requireAuthenticatedActor(loginReturnUrl);

  if (!orderId) {
    return (
      <GlassCard className="space-y-3">
        <p className="text-sm text-zinc-300">Falta el identificador de orden.</p>
        <Link href="/explorar" className="text-xs font-bold text-[#FF8A3D] underline">
          Volver a explorar
        </Link>
      </GlassCard>
    );
  }

  const admin = createSupabaseAdminClient();
  let { data: order } = await admin
    .from("orders")
    .select("id, venue_id, buyer_id, gross_amount_cents, status, paid_at, venues(name)")
    .eq("id", orderId)
    .eq("buyer_id", actor.profile.id)
    .maybeSingle();

  if (!order) {
    return (
      <GlassCard accent="danger">
        <p className="text-sm text-zinc-200">Orden no encontrada.</p>
      </GlassCard>
    );
  }

  // Conciliación activa contra Mercado Pago si el webhook todavía no impactó
  if (order.status === "pending" || order.status === "expired") {
    const sync = await syncPendingOrderWithMercadoPago({
      orderId: order.id as string,
      mpPaymentIdHint: paymentHint,
    });
    if (sync.synced) {
      const refreshed = await admin
        .from("orders")
        .select("id, venue_id, buyer_id, gross_amount_cents, status, paid_at, venues(name)")
        .eq("id", orderId)
        .eq("buyer_id", actor.profile.id)
        .maybeSingle();
      if (refreshed.data) {
        order = refreshed.data;
      }
    }
  }

  const venueName =
    (order.venues as unknown as { name?: string } | null)?.name ?? "Boliche";

  if (order.status === "paid") {
    const emittedPasses = await getBuyerQrWalletItems(
      actor.profile.id,
      order.id as string,
    );
    const hasTickets = emittedPasses.some((p) => p.passType === "ticket");
    const hasConsumptions = emittedPasses.some(
      (p) => p.passType === "consumption",
    );
    const misQrHref =
      !hasTickets && hasConsumptions ? "/mis-qr?tab=consumption" : "/mis-qr";

    return (
      <div className="space-y-4">
        <GlassCard accent="emerald" className="space-y-4">
          <StatusBadge label="Compra confirmada" tone="success" />
          <h1 className="text-xl font-bold text-white">
            ¡Tus códigos QR ya están listos!
          </h1>
          <p className="text-sm text-zinc-300">
            Compra en <strong className="text-white">{venueName}</strong> por{" "}
            <strong className="font-mono text-white">
              {formatMoneyArsFromCents(order.gross_amount_cents as number)}
            </strong>
            . Cada entrada y consumición tiene su QR individual de un solo uso.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href={misQrHref}
              className="btn-pandapay-primary rounded-xl px-5 py-2.5 text-sm font-bold text-white"
            >
              Abrir Mis QR ({emittedPasses.length})
            </Link>
            <Link
              href="/explorar"
              className="glass-pill rounded-xl px-4 py-2.5 text-sm font-semibold text-zinc-200"
            >
              Seguir explorando
            </Link>
          </div>
        </GlassCard>

        {emittedPasses.length > 0 && (
          <CheckoutPassesPreview passes={emittedPasses} />
        )}
      </div>
    );
  }

  if (order.status === "pending") {
    return (
      <div className="space-y-4">
        <PaymentStatusCard status="pending" />
        <div className="flex gap-2.5">
          <Link
            href={`/checkout/resultado?orderId=${order.id}${paymentHint ? `&payment_id=${encodeURIComponent(paymentHint)}` : ""}`}
            className="glass-pill rounded-xl px-4 py-2 text-xs font-semibold text-white"
          >
            Actualizar estado
          </Link>
          <Link
            href="/mis-qr"
            className="glass-pill rounded-xl px-4 py-2 text-xs font-semibold text-zinc-300"
          >
            Ir a Mis QR
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PaymentStatusCard status="rejected" />
      <Link
        href="/explorar"
        className="glass-pill inline-block rounded-xl px-4 py-2 text-xs font-semibold text-white"
      >
        Volver a explorar boliches
      </Link>
    </div>
  );
}
