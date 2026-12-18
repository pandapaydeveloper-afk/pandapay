"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { WalletQrPassItem } from "@/app/api/client/my-qrs/route";
import {
  QrPassDetailModal,
  QrPassItemList,
} from "@/components/client/QrPassListAndModal";
import {
  VenueBrandChip,
  VenueProfileBanner,
  type PublicVenueProfile,
} from "@/components/client/VenueProfileBanner";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatMoneyArsFromCents } from "@/modules/ticketing/recurrence";
import { TIER_CATEGORY_LABELS } from "@/modules/ticketing/tier-capacity";
import type { TicketTierCategory } from "@/types/domain";

export interface ClientBatch {
  id: string;
  name: string;
  price_cents: number;
  available_stock: number;
}

export interface ClientTicketType {
  id: string;
  name: string;
  tier_category: TicketTierCategory;
  total_capacity: number;
  tier_remaining_capacity: number;
  entry_valid_from: string;
  entry_valid_until: string;
  activeBatch: ClientBatch | null;
}

export interface ClientEventItem {
  id: string;
  title: string;
  event_date: string;
  doors_open_at: string;
  doors_close_at: string;
  ticketTypes: ClientTicketType[];
}

export interface ClientCategoryItem {
  id: string;
  name: string;
}

export interface ClientProductPresale {
  id: string;
  title: string | null;
  discount_percent: number;
  discounted_price_cents: number;
  ends_at: string;
  remaining_units: number | null;
}

export interface ClientProductItem {
  id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  image_url: string | null;
  price_cents: number;
  activePresale: ClientProductPresale | null;
}

interface CartEntry {
  key: string;
  itemType: "ticket" | "product";
  refId: string;
  name: string;
  subtitle: string;
  unitPriceCents: number;
  regularPriceCents?: number;
  quantity: number;
  maxQuantity?: number;
}

export function VenueDetailClient({
  venue,
  events,
  categories,
  products,
  initialVenuePasses = [],
}: {
  venue: PublicVenueProfile;
  events: ClientEventItem[];
  categories: ClientCategoryItem[];
  products: ClientProductItem[];
  initialVenuePasses?: WalletQrPassItem[];
}) {
  const [activeTab, setActiveTab] = useState<"tickets" | "consumptions">(
    "tickets",
  );
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [venuePasses, setVenuePasses] = useState<WalletQrPassItem[]>(() =>
    initialVenuePasses.filter((p) => p.venueId === venue.id),
  );
  const [selectedPassId, setSelectedPassId] = useState<string | null>(null);

  const refreshVenuePasses = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/client/my-qrs?venueId=${encodeURIComponent(venue.id)}`,
      );
      if (res.ok) {
        const data = (await res.json()) as { items?: WalletQrPassItem[] };
        if (data.items) {
          setVenuePasses(data.items.filter((p) => p.venueId === venue.id));
        }
      }
    } catch {
      // Silencioso en baja señal
    }
  }, [venue.id]);

  const hasLiveVenueDrink = venuePasses.some(
    (p) =>
      p.passType === "consumption" &&
      (p.status === "active" || p.status === "preparing"),
  );

  useEffect(() => {
    if (!hasLiveVenueDrink) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        void refreshVenuePasses();
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [hasLiveVenueDrink, refreshVenuePasses]);

  const venueTicketPasses = useMemo(
    () => venuePasses.filter((p) => p.passType === "ticket"),
    [venuePasses],
  );
  const venueConsumptionPasses = useMemo(
    () => venuePasses.filter((p) => p.passType === "consumption"),
    [venuePasses],
  );
  const selectedVenuePass = useMemo(
    () => venuePasses.find((p) => p.id === selectedPassId) ?? null,
    [venuePasses, selectedPassId],
  );

  async function handleCheckout() {
    if (cart.length === 0) return;
    setCheckoutBusy(true);
    setCheckoutError(null);
    setNeedsLogin(false);

    try {
      const idempotencyKey =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? `ord-${crypto.randomUUID()}`
          : `ord-${Date.now()}`;

      const res = await fetch("/api/client/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueId: venue.id,
          idempotencyKey,
          items: cart.map((item) => ({
            itemType: item.itemType,
            itemRefId: item.refId,
            quantity: item.quantity,
          })),
        }),
      });

      const data = (await res.json()) as {
        initPoint?: string;
        sandboxInitPoint?: string;
        error?: string;
      };

      if (res.status === 401) {
        setNeedsLogin(true);
        setCheckoutError("Iniciá sesión para completar tu compra.");
        return;
      }

      if (!res.ok) {
        setCheckoutError(data.error ?? "No se pudo iniciar el pago.");
        return;
      }

      const targetUrl = data.initPoint || data.sandboxInitPoint;
      if (targetUrl) {
        window.location.href = targetUrl;
      } else {
        setCheckoutError("Mercado Pago no devolvió URL de pago.");
      }
    } catch {
      setCheckoutError("Error de conexión al iniciar el checkout.");
    } finally {
      setCheckoutBusy(false);
    }
  }

  const visibleProducts = useMemo(() => {
    if (selectedCategoryId === "all") return products;
    return products.filter((p) => p.category_id === selectedCategoryId);
  }, [products, selectedCategoryId]);

  const ticketCartItems = cart.filter((c) => c.itemType === "ticket");
  const drinkCartItems = cart.filter((c) => c.itemType === "product");
  const totalCount = cart.reduce((acc, c) => acc + c.quantity, 0);
  const totalCents = cart.reduce(
    (acc, c) => acc + c.unitPriceCents * c.quantity,
    0,
  );

  function addToCart(entry: Omit<CartEntry, "quantity">) {
    setCart((prev) => {
      const existing = prev.find((i) => i.key === entry.key);
      if (existing) {
        if (
          entry.maxQuantity !== undefined &&
          existing.quantity >= entry.maxQuantity
        ) {
          return prev;
        }
        return prev.map((i) =>
          i.key === entry.key ? { ...i, quantity: i.quantity + 1 } : i,
        );
      }
      return [...prev, { ...entry, quantity: 1 }];
    });
  }

  function updateQty(key: string, delta: number) {
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.key !== key) return i;
          const next = i.quantity + delta;
          if (i.maxQuantity !== undefined && next > i.maxQuantity) return i;
          return { ...i, quantity: next };
        })
        .filter((i) => i.quantity > 0),
    );
  }

  return (
    <div className="space-y-5 pb-24">
      <Link
        href="/explorar"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-300 hover:text-white"
      >
        ← Volver a explorar
      </Link>

      {/* Perfil completo del boliche (portada, logo, descripción, redes, video y galería) */}
      <VenueProfileBanner venue={venue} />

      {/* Dos secciones claramente separadas: Entradas y Consumiciones */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-white/5 p-1.5">
        <button
          type="button"
          onClick={() => setActiveTab("tickets")}
          className={`cursor-pointer rounded-xl py-2.5 text-sm font-bold transition ${
            activeTab === "tickets"
              ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white shadow-lg"
              : "text-zinc-300 hover:text-white"
          }`}
        >
          Entradas
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("consumptions")}
          className={`cursor-pointer rounded-xl py-2.5 text-sm font-bold transition ${
            activeTab === "consumptions"
              ? "bg-gradient-to-r from-[#FF6B2B] to-[#7C3AED] text-white shadow-lg"
              : "text-zinc-300 hover:text-white"
          }`}
        >
          Consumiciones
        </button>
      </div>

      {activeTab === "tickets" ? (
        <div className="space-y-4">
          <VenueBrandChip
            logoUrl={venue.logo_url}
            venueName={venue.name}
            sectionLabel="Entradas y pases"
          />
          {venueTicketPasses.length > 0 && (
            <GlassCard accent="violet" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-white">
                  Tus entradas en {venue.name}
                </h2>
                <StatusBadge
                  label={`${venueTicketPasses.filter((p) => p.status === "active").length} disp.`}
                  tone="violet"
                />
              </div>
              <QrPassItemList
                items={venueTicketPasses}
                onSelect={(item) => setSelectedPassId(item.id)}
              />
            </GlassCard>
          )}

          {events.length === 0 ? (
            <GlassCard>
              <p className="text-sm text-zinc-300">
                Este boliche aún no publicó fechas próximas.
              </p>
            </GlassCard>
          ) : (
            events.map((ev) => (
              <GlassCard key={ev.id} accent="violet" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-base font-bold text-white">
                      {ev.title}
                    </p>
                    <p className="text-xs text-zinc-300">
                      Fecha válida:{" "}
                      <strong className="text-white">{ev.event_date}</strong> •{" "}
                      {new Date(ev.doors_open_at).toLocaleTimeString("es-AR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                      a{" "}
                      {new Date(ev.doors_close_at).toLocaleTimeString("es-AR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                </div>

                {ev.ticketTypes.length === 0 ? (
                  <p className="text-xs text-zinc-400">
                    Sin tipos de entrada cargados todavía.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {ev.ticketTypes.map((tt) => {
                      const available = tt.activeBatch
                        ? Math.min(
                            tt.activeBatch.available_stock,
                            tt.tier_remaining_capacity,
                          )
                        : 0;
                      const isSoldOut = Boolean(tt.activeBatch) && available <= 0;

                      return (
                      <div
                        key={tt.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/30 p-3"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-white">
                              {tt.name}
                            </p>
                            <StatusBadge
                              label={TIER_CATEGORY_LABELS[tt.tier_category]}
                              tone={tt.tier_category === "vip" ? "violet" : "orange"}
                            />
                          </div>
                          <p className="text-[11px] text-zinc-400">
                            Ingreso:{" "}
                            {new Date(tt.entry_valid_from).toLocaleTimeString(
                              "es-AR",
                              { hour: "2-digit", minute: "2-digit" },
                            )}{" "}
                            –{" "}
                            {new Date(tt.entry_valid_until).toLocaleTimeString(
                              "es-AR",
                              { hour: "2-digit", minute: "2-digit" },
                            )}{" "}
                            • QR disponible 30 min antes
                          </p>
                          {tt.activeBatch ? (
                            isSoldOut ? (
                              <StatusBadge
                                label="Cupo agotado"
                                tone="danger"
                              />
                            ) : (
                              <StatusBadge
                                label={`${tt.activeBatch.name} • ${available} disp.`}
                                tone="violet"
                              />
                            )
                          ) : (
                            <StatusBadge label="Sin tanda activa" tone="neutral" />
                          )}
                        </div>

                        {tt.activeBatch && (
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-sm font-bold text-white">
                              {formatMoneyArsFromCents(
                                tt.activeBatch.price_cents,
                              )}
                            </span>
                            <button
                              type="button"
                              disabled={isSoldOut}
                              onClick={() =>
                                addToCart({
                                  key: `ticket:${tt.activeBatch!.id}`,
                                  itemType: "ticket",
                                  refId: tt.activeBatch!.id,
                                  name: `${tt.name} (${ev.event_date})`,
                                  subtitle: `${TIER_CATEGORY_LABELS[tt.tier_category]} • ${tt.activeBatch!.name}`,
                                  unitPriceCents: tt.activeBatch!.price_cents,
                                  maxQuantity: available,
                                })
                              }
                              className="cursor-pointer rounded-xl bg-[#FF6B2B] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#FF8A3D] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {isSoldOut ? "Agotado" : "+ Agregar"}
                            </button>
                          </div>
                        )}
                      </div>
                      );
                    })}
                  </div>
                )}
              </GlassCard>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {venueConsumptionPasses.length > 0 && (
            <GlassCard accent="orange" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-white">
                  Tus consumiciones en {venue.name}
                </h2>
                <StatusBadge
                  label={`${venueConsumptionPasses.filter((p) => p.status === "active" || p.status === "preparing").length} disp.`}
                  tone="orange"
                />
              </div>
              <QrPassItemList
                items={venueConsumptionPasses}
                onSelect={(item) => setSelectedPassId(item.id)}
              />
            </GlassCard>
          )}

          <VenueBrandChip
            logoUrl={venue.logo_url}
            venueName={venue.name}
            sectionLabel="Barra y consumiciones"
          />

          {categories.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategoryId("all")}
                className={`cursor-pointer whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                  selectedCategoryId === "all"
                    ? "border border-[#FF6B2B]/60 bg-[#FF6B2B]/25 text-white"
                    : "glass-pill text-zinc-300"
                }`}
              >
                Todos
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`cursor-pointer whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                    selectedCategoryId === cat.id
                      ? "border border-[#FF6B2B]/60 bg-[#FF6B2B]/25 text-white"
                      : "glass-pill text-zinc-300"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}

          {venue.sync_sales_with_schedule && !venue.isOpenNow && (
            <GlassCard className="border-amber-400/30 bg-amber-500/10 py-3">
              <p className="text-xs text-amber-200">
                El boliche está fuera de su horario fijo de barra. Podés comprar
                consumiciones con <strong>Preventa anticipada (% OFF)</strong>;
                la venta regular en barra se habilita al abrir el local.
              </p>
            </GlassCard>
          )}

          {visibleProducts.length === 0 ? (
            <GlassCard>
              <p className="text-sm text-zinc-300">
                No hay consumiciones disponibles en esta categoría.
              </p>
            </GlassCard>
          ) : (
            <div className="space-y-3">
              {visibleProducts.map((prod) => {
                const presale = prod.activePresale;
                const regularBlockedBySchedule =
                  Boolean(venue.sync_sales_with_schedule) &&
                  !venue.isOpenNow &&
                  !presale;
                const finalPriceCents = presale
                  ? presale.discounted_price_cents
                  : prod.price_cents;

                return (
                <GlassCard
                  key={prod.id}
                  className="flex items-center justify-between gap-3 p-3.5"
                >
                  <div className="flex items-center gap-3">
                    {prod.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={prod.image_url}
                        alt={prod.name}
                        className="h-14 w-14 rounded-xl object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-white/10 text-[11px] text-zinc-400">
                        Trago
                      </div>
                    )}
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-bold text-white">{prod.name}</p>
                        {presale && (
                          <StatusBadge
                            label={`Preventa ${presale.discount_percent}% OFF`}
                            tone="orange"
                          />
                        )}
                      </div>
                      {prod.description && (
                        <p className="text-xs text-zinc-400">
                          {prod.description}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        {presale && (
                          <span className="font-mono text-xs text-zinc-400 line-through">
                            {formatMoneyArsFromCents(prod.price_cents)}
                          </span>
                        )}
                        <p className="font-mono text-sm font-semibold text-[#FF8A3D]">
                          {formatMoneyArsFromCents(finalPriceCents)}
                        </p>
                        {presale?.remaining_units !== null &&
                          presale?.remaining_units !== undefined && (
                            <span className="text-[11px] text-violet-200">
                              • Quedan {presale.remaining_units} en promo
                            </span>
                          )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={regularBlockedBySchedule}
                    onClick={() =>
                      addToCart({
                        key: `product:${prod.id}`,
                        itemType: "product",
                        refId: prod.id,
                        name: prod.name,
                        subtitle: presale
                          ? `Preventa ${presale.discount_percent}% OFF`
                          : "Consumición en barra",
                        unitPriceCents: finalPriceCents,
                        regularPriceCents: presale ? prod.price_cents : undefined,
                        maxQuantity: presale?.remaining_units ?? undefined,
                      })
                    }
                    className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#FF6B2B]/50 bg-[#FF6B2B]/20 text-lg font-bold text-[#FF8A3D] transition hover:bg-[#FF6B2B]/35 disabled:cursor-not-allowed disabled:opacity-35"
                    aria-label={
                      regularBlockedBySchedule
                        ? `${prod.name} disponible en horario de apertura`
                        : `Agregar ${prod.name}`
                    }
                    title={
                      regularBlockedBySchedule
                        ? "Disponible en horario de apertura"
                        : undefined
                    }
                  >
                    +
                  </button>
                </GlassCard>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Barra flotante de carrito */}
      {totalCount > 0 && (
        <div className="fixed right-0 bottom-4 left-0 z-30 mx-auto max-w-md px-4 sm:max-w-xl">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="btn-pandapay-primary flex w-full cursor-pointer items-center justify-between rounded-2xl px-5 py-3.5 text-sm font-bold text-white shadow-2xl"
          >
            <span>
              Ver carrito ({totalCount}{" "}
              {totalCount === 1 ? "QR individual" : "QR individuales"})
            </span>
            <span className="font-mono">
              {formatMoneyArsFromCents(totalCents)}
            </span>
          </button>
        </div>
      )}

      {/* Modal de carrito unificado separado en Entradas y Consumiciones */}
      {cartOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center">
          <GlassCard className="w-full max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                Tu Compra — {venue.name}
              </h2>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="cursor-pointer text-xs text-zinc-400 hover:text-white"
              >
                Cerrar
              </button>
            </div>

            {ticketCartItems.length > 0 && (
              <div className="space-y-2 rounded-xl border border-[#7C3AED]/35 bg-[#7C3AED]/10 p-3">
                <p className="text-xs font-bold text-[#C4B5FD]">Entradas</p>
                {ticketCartItems.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-2 text-xs text-white"
                  >
                    <div>
                      <p className="font-semibold">
                        {item.quantity}x {item.name}
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        Generará {item.quantity} QR de entrada
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateQty(item.key, -1)}
                        className="glass-pill h-6 w-6 cursor-pointer rounded-md"
                      >
                        -
                      </button>
                      <span className="font-mono">
                        {formatMoneyArsFromCents(
                          item.unitPriceCents * item.quantity,
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.key, 1)}
                        className="glass-pill h-6 w-6 cursor-pointer rounded-md"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {drinkCartItems.length > 0 && (
              <div className="space-y-2 rounded-xl border border-[#FF6B2B]/35 bg-[#FF6B2B]/10 p-3">
                <p className="text-xs font-bold text-[#FF8A3D]">
                  Consumiciones
                </p>
                {drinkCartItems.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-2 text-xs text-white"
                  >
                    <div>
                      <p className="font-semibold">
                        {item.quantity}x {item.name}
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        Generará {item.quantity} QR individuales de barra
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateQty(item.key, -1)}
                        className="glass-pill h-6 w-6 cursor-pointer rounded-md"
                      >
                        -
                      </button>
                      <span className="font-mono">
                        {formatMoneyArsFromCents(
                          item.unitPriceCents * item.quantity,
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.key, 1)}
                        className="glass-pill h-6 w-6 cursor-pointer rounded-md"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-white/10 pt-3">
              <span className="text-sm text-zinc-300">Total a pagar:</span>
              <span className="font-mono text-xl font-extrabold text-white">
                {formatMoneyArsFromCents(totalCents)}
              </span>
            </div>

            {checkoutError && (
              <div
                role="alert"
                className="space-y-2 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2.5 text-xs text-rose-200"
              >
                <p>{checkoutError}</p>
                {needsLogin && (
                  <Link
                    href="/login"
                    className="inline-block font-bold text-[#FF8A3D] underline"
                  >
                    Ir a iniciar sesión →
                  </Link>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={checkoutBusy}
              onClick={handleCheckout}
              className="btn-pandapay-primary w-full cursor-pointer rounded-xl px-4 py-3 text-sm font-bold text-white transition hover:opacity-95 disabled:opacity-60"
            >
              {checkoutBusy
                ? "Preparando pago en Mercado Pago..."
                : "Pagar con Mercado Pago"}
            </button>
          </GlassCard>
        </div>
      )}
      <QrPassDetailModal
        item={selectedVenuePass}
        onClose={() => setSelectedPassId(null)}
      />
    </div>
  );
}
