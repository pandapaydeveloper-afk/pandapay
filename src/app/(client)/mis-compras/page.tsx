import Link from "next/link";
import { VenueLogoAvatar } from "@/components/client/VenueProfileBanner";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedActor } from "@/modules/auth/server";
import { syncRecentPendingBuyerOrders } from "@/modules/payments/confirm-order";
import { formatMoneyArsFromCents } from "@/modules/ticketing/recurrence";
import type { OrderStatus } from "@/types/domain";

const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; tone: "success" | "orange" | "danger" | "neutral" | "violet" }
> = {
  paid: { label: "Pagada", tone: "success" },
  pending: { label: "Pendiente", tone: "orange" },
  expired: { label: "Vencida", tone: "neutral" },
  failed: { label: "Rechazada / Fallida", tone: "danger" },
  refunded: { label: "Reembolsada", tone: "violet" },
};

interface OrderItemRow {
  id: string;
  order_id: string;
  item_type: "ticket" | "product";
  snapshot_name: string;
  unit_price_cents: number;
  regular_unit_price_cents?: number | null;
  discount_percent?: number | null;
  quantity_purchased: number;
  event_date_snapshot: string | null;
  entry_window_snapshot: string | null;
}

export default async function MisComprasPage() {
  const actor = await requireAuthenticatedActor("/login?next=/mis-compras");

  await syncRecentPendingBuyerOrders(actor.profile.id);

  const admin = createSupabaseAdminClient();
  const { data: orders } = await admin
    .from("orders")
    .select(
      "id, venue_id, status, gross_amount_cents, payment_mode_snapshot, paid_at, expires_at, created_at",
    )
    .eq("buyer_id", actor.profile.id)
    .order("created_at", { ascending: false })
    .limit(50);

  const orderList = orders ?? [];
  const orderIds = orderList.map((o) => o.id as string);
  const venueIds = Array.from(new Set(orderList.map((o) => o.venue_id as string)));

  const [itemsRes, venuesRes] = await Promise.all([
    orderIds.length
      ? admin
          .from("order_items")
          .select(
            "id, order_id, item_type, snapshot_name, unit_price_cents, regular_unit_price_cents, discount_percent, quantity_purchased, event_date_snapshot, entry_window_snapshot",
          )
          .in("order_id", orderIds)
      : Promise.resolve({ data: [], error: null }),
    venueIds.length
      ? admin
          .from("venues")
          .select("id, name, slug, logo_url")
          .in("id", venueIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  let itemsData = itemsRes.data as OrderItemRow[] | null;
  if (itemsRes.error && orderIds.length > 0) {
    const fallbackItems = await admin
      .from("order_items")
      .select(
        "id, order_id, item_type, snapshot_name, unit_price_cents, quantity_purchased, event_date_snapshot, entry_window_snapshot",
      )
      .in("order_id", orderIds);
    itemsData = (fallbackItems.data ?? []) as OrderItemRow[];
  }

  const venueMap = new Map<
    string,
    { name: string; slug: string | null; logo_url: string | null }
  >(
    (venuesRes.data ?? []).map((v) => [
      v.id as string,
      {
        name: v.name as string,
        slug: (v.slug as string | null) ?? null,
        logo_url: (v.logo_url as string | null) ?? null,
      },
    ]),
  );

  const itemsByOrder = new Map<string, OrderItemRow[]>();
  for (const it of itemsData ?? []) {
    const list = itemsByOrder.get(it.order_id) ?? [];
    list.push(it);
    itemsByOrder.set(it.order_id, list);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-white">
            Historial de Compras
          </h1>
          <p className="text-xs text-zinc-400">
            Tus órdenes pagadas, pendientes y vencidas en PandaPay.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/mis-qr"
            className="glass-pill rounded-xl px-3.5 py-1.5 text-xs font-semibold text-[#FF8A3D] hover:bg-white/10"
          >
            Ver Mis QRs
          </Link>
          <Link
            href="/explorar"
            className="glass-pill rounded-xl px-3.5 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
          >
            Explorar
          </Link>
        </div>
      </div>

      {orderList.length === 0 ? (
        <GlassCard className="space-y-3 text-center">
          <p className="text-sm text-zinc-300">
            Todavía no realizaste compras en PandaPay.
          </p>
          <Link
            href="/explorar"
            className="btn-pandapay-primary inline-flex rounded-xl px-4 py-2 text-xs font-bold text-white"
          >
            Descubrir boliches
          </Link>
        </GlassCard>
      ) : (
        <div className="space-y-3.5">
          {orderList.map((order) => {
            const orderId = order.id as string;
            const venueInfo = venueMap.get(order.venue_id as string);
            const status = order.status as OrderStatus;
            const statusMeta = ORDER_STATUS_META[status] ?? {
              label: status,
              tone: "neutral" as const,
            };
            const orderItems = itemsByOrder.get(orderId) ?? [];
            const tickets = orderItems.filter((i) => i.item_type === "ticket");
            const drinks = orderItems.filter((i) => i.item_type === "product");
            const totalUnits = orderItems.reduce(
              (acc, i) => acc + i.quantity_purchased,
              0,
            );

            return (
              <GlassCard
                key={orderId}
                accent={status === "paid" ? "violet" : "none"}
                className="space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <VenueLogoAvatar
                      logoUrl={venueInfo?.logo_url ?? null}
                      venueName={venueInfo?.name ?? "Boliche"}
                      size="sm"
                    />
                    <div>
                      <p className="text-sm font-bold text-white">
                        {venueInfo?.name ?? "Boliche"}
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        {new Date(order.created_at as string).toLocaleString(
                          "es-AR",
                          {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          },
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <StatusBadge
                      label={statusMeta.label}
                      tone={statusMeta.tone}
                    />
                    <p className="mt-1 font-mono text-sm font-extrabold text-[#FF8A3D]">
                      {formatMoneyArsFromCents(
                        order.gross_amount_cents as number,
                      )}
                    </p>
                  </div>
                </div>

                {tickets.length > 0 && (
                  <div className="space-y-1 rounded-xl border border-[#7C3AED]/25 bg-[#7C3AED]/10 p-2.5 text-xs">
                    <p className="text-[11px] font-bold text-[#C4B5FD]">
                      Entradas
                    </p>
                    {tickets.map((it) => (
                      <div
                        key={it.id}
                        className="flex items-center justify-between gap-2 text-zinc-200"
                      >
                        <span>
                          {it.quantity_purchased}x {it.snapshot_name}
                          {it.event_date_snapshot
                            ? ` (${it.event_date_snapshot})`
                            : ""}
                        </span>
                        <span className="font-mono text-white">
                          {formatMoneyArsFromCents(
                            it.unit_price_cents * it.quantity_purchased,
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {drinks.length > 0 && (
                  <div className="space-y-1 rounded-xl border border-[#FF6B2B]/25 bg-[#FF6B2B]/10 p-2.5 text-xs">
                    <p className="text-[11px] font-bold text-[#FF8A3D]">
                      Consumiciones
                    </p>
                    {drinks.map((it) => (
                      <div
                        key={it.id}
                        className="flex items-center justify-between gap-2 text-zinc-200"
                      >
                        <span>
                          {it.quantity_purchased}x {it.snapshot_name}
                          {(it.discount_percent ?? 0) > 0 && (
                            <span className="ml-1 text-[10px] font-semibold text-emerald-300">
                              ({it.discount_percent}% OFF)
                            </span>
                          )}
                        </span>
                        <span className="font-mono text-white">
                          {formatMoneyArsFromCents(
                            it.unit_price_cents * it.quantity_purchased,
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-[11px] text-zinc-400">
                  <span className="font-mono">
                    Orden #{orderId.slice(0, 8)} • {totalUnits} QR
                    {totalUnits === 1 ? "" : "s"}
                  </span>
                  <div className="flex gap-2">
                    {venueInfo?.slug && (
                      <Link
                        href={`/boliche/${venueInfo.slug}`}
                        className="text-zinc-300 underline hover:text-white"
                      >
                        Ver boliche
                      </Link>
                    )}
                    {status === "paid" && (
                      <Link
                        href="/mis-qr"
                        className="font-semibold text-[#FF8A3D] underline"
                      >
                        Abrir QRs →
                      </Link>
                    )}
                  </div>
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
