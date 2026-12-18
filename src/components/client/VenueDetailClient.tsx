"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatMoneyArsFromCents } from "@/modules/ticketing/recurrence";

export interface ClientBatch {
  id: string;
  name: string;
  price_cents: number;
  available_stock: number;
}

export interface ClientTicketType {
  id: string;
  name: string;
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

export interface ClientProductItem {
  id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  image_url: string | null;
  price_cents: number;
}

interface CartEntry {
  key: string;
  itemType: "ticket" | "product";
  refId: string;
  name: string;
  subtitle: string;
  unitPriceCents: number;
  quantity: number;
}

export function VenueDetailClient({
  venue,
  events,
  categories,
  products,
}: {
  venue: {
    id: string;
    name: string;
    city: string | null;
    address: string | null;
    description: string | null;
    cover_url: string | null;
  };
  events: ClientEventItem[];
  categories: ClientCategoryItem[];
  products: ClientProductItem[];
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
        .map((i) => (i.key === key ? { ...i, quantity: i.quantity + delta } : i))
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

      {/* Hero del boliche */}
      <GlassCard className="overflow-hidden p-0">
        <div className="relative h-44 w-full bg-gradient-to-tr from-[#12101B] via-[#7C3AED]/30 to-[#FF6B2B]/30">
          {venue.cover_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={venue.cover_url}
              alt={venue.name}
              className="h-full w-full object-cover opacity-85"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0A10] via-[#0B0A10]/30 to-transparent" />
          <div className="absolute right-4 bottom-4 left-4">
            <h1 className="text-2xl font-extrabold text-white">{venue.name}</h1>
            <p className="text-xs text-zinc-300">
              {[venue.city, venue.address].filter(Boolean).join(" • ")}
            </p>
          </div>
        </div>
      </GlassCard>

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
                    {ev.ticketTypes.map((tt) => (
                      <div
                        key={tt.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/30 p-3"
                      >
                        <div className="space-y-1">
                          <p className="text-sm font-bold text-white">
                            {tt.name}
                          </p>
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
                            )}
                          </p>
                          {tt.activeBatch ? (
                            <StatusBadge
                              label={`${tt.activeBatch.name} • ${tt.activeBatch.available_stock} disp.`}
                              tone="violet"
                            />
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
                              onClick={() =>
                                addToCart({
                                  key: `ticket:${tt.activeBatch!.id}`,
                                  itemType: "ticket",
                                  refId: tt.activeBatch!.id,
                                  name: `${tt.name} (${ev.event_date})`,
                                  subtitle: tt.activeBatch!.name,
                                  unitPriceCents: tt.activeBatch!.price_cents,
                                })
                              }
                              className="cursor-pointer rounded-xl bg-[#FF6B2B] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#FF8A3D]"
                            >
                              + Agregar
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </GlassCard>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-4">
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

          {visibleProducts.length === 0 ? (
            <GlassCard>
              <p className="text-sm text-zinc-300">
                No hay consumiciones disponibles en esta categoría.
              </p>
            </GlassCard>
          ) : (
            <div className="space-y-3">
              {visibleProducts.map((prod) => (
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
                    <div>
                      <p className="text-sm font-bold text-white">{prod.name}</p>
                      {prod.description && (
                        <p className="text-xs text-zinc-400">
                          {prod.description}
                        </p>
                      )}
                      <p className="font-mono text-sm font-semibold text-[#FF8A3D]">
                        {formatMoneyArsFromCents(prod.price_cents)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      addToCart({
                        key: `product:${prod.id}`,
                        itemType: "product",
                        refId: prod.id,
                        name: prod.name,
                        subtitle: "Consumición en barra",
                        unitPriceCents: prod.price_cents,
                      })
                    }
                    className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#FF6B2B]/50 bg-[#FF6B2B]/20 text-lg font-bold text-[#FF8A3D] transition hover:bg-[#FF6B2B]/35"
                    aria-label={`Agregar ${prod.name}`}
                  >
                    +
                  </button>
                </GlassCard>
              ))}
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
    </div>
  );
}
