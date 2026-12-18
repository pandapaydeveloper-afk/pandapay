"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatMoneyArsFromCents } from "@/modules/ticketing/recurrence";

export interface CategoryRow {
  id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
}

export interface ProductRow {
  id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  image_url: string | null;
  price_cents: number;
  is_available: boolean;
}

interface CatalogManagerProps {
  venueId: string;
  canManageProducts: boolean;
  canEditPrices: boolean;
  categories: CategoryRow[];
  products: ProductRow[];
}

export function CatalogManager({
  venueId,
  canManageProducts,
  canEditPrices,
  categories,
  products,
}: CatalogManagerProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [catName, setCatName] = useState("");
  const [prodName, setProdName] = useState("");
  const [prodCategoryId, setProdCategoryId] = useState(categories[0]?.id ?? "");
  const [prodPricePesos, setProdPricePesos] = useState("");
  const [prodDesc, setProdDesc] = useState("");
  const [prodImageUrl, setProdImageUrl] = useState("");

  const [editingPriceById, setEditingPriceById] = useState<
    Record<string, string>
  >(() =>
    Object.fromEntries(
      products.map((p) => [p.id, String(Math.round(p.price_cents / 100))]),
    ),
  );

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/catalog/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ venueId, name: catName }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo crear la categoría.");
        return;
      }
      setCatName("");
      setFeedback("Categoría creada.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadImage(file: File) {
    setErrorMsg(null);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("venueId", venueId);
      fd.append("folder", "products");
      fd.append("file", file);

      const res = await fetch("/api/admin/catalog/upload", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json()) as {
        publicUrl?: string;
        watermarked?: boolean;
        error?: string;
      };
      if (!res.ok || !data.publicUrl) {
        setErrorMsg(data.error ?? "Error subiendo foto.");
        return;
      }
      setProdImageUrl(data.publicUrl);
      setFeedback(
        data.watermarked
          ? "Foto cargada con marca de agua automática en esquina inferior derecha."
          : "Foto cargada correctamente.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateProduct(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      const priceCents = Math.round(Number(prodPricePesos) * 100);
      const res = await fetch("/api/admin/catalog/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueId,
          categoryId: prodCategoryId || null,
          name: prodName,
          description: prodDesc || null,
          imageUrl: prodImageUrl || null,
          priceCents,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo crear el producto.");
        return;
      }
      setProdName("");
      setProdPricePesos("");
      setProdDesc("");
      setProdImageUrl("");
      setFeedback("Producto agregado a Consumiciones.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function updatePrice(productId: string) {
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      const pesos = Number(editingPriceById[productId] ?? "0");
      const priceCents = Math.round(pesos * 100);
      const res = await fetch("/api/admin/catalog/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ venueId, productId, priceCents }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "No se pudo actualizar el precio.");
        return;
      }
      setFeedback("Precio actualizado y auditado.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggleAvailability(prod: ProductRow) {
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/catalog/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueId,
          productId: prod.id,
          isAvailable: !prod.is_available,
        }),
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        setErrorMsg(d.error ?? "No se pudo cambiar la disponibilidad.");
        return;
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-6">
      {errorMsg && (
        <p role="alert" className="rounded-2xl bg-rose-500/15 px-4 py-3 text-sm text-rose-200">
          {errorMsg}
        </p>
      )}
      {feedback && (
        <p className="rounded-2xl bg-emerald-500/15 px-4 py-3 text-sm text-emerald-200">
          {feedback}
        </p>
      )}

      {canManageProducts && (
        <div className="grid gap-5 lg:grid-cols-2">
          <GlassCard className="space-y-4">
            <h2 className="text-lg font-bold text-white">
              Categorías de Consumiciones
            </h2>
            <form onSubmit={handleCreateCategory} className="flex gap-2">
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Ej: Tragos, Botellas, Sin alcohol"
                className="flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
              />
              <button
                type="submit"
                disabled={busy}
                className="glass-pill cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                Agregar
              </button>
            </form>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <StatusBadge key={c.id} label={c.name} tone="orange" />
              ))}
            </div>
          </GlassCard>

          <GlassCard accent="orange" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-white">
                Nuevo Producto / Trago
              </h2>
              <Link
                href="/admin/consumiciones/preventa"
                className="glass-pill rounded-xl px-3 py-1 text-xs font-semibold text-[#FF8A3D] hover:bg-white/10"
              >
                Preventas % OFF →
              </Link>
            </div>
            <form onSubmit={handleCreateProduct} className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="Ej: Fernet con Coca"
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
                />
                <input
                  type="number"
                  min={0}
                  required
                  value={prodPricePesos}
                  onChange={(e) => setProdPricePesos(e.target.value)}
                  placeholder="Precio en $ (ej: 8500)"
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={prodCategoryId}
                  onChange={(e) => setProdCategoryId(e.target.value)}
                  className="rounded-xl border border-white/15 bg-[#12101B] px-3 py-2 text-sm text-white"
                >
                  <option value="">Sin categoría</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadImage(f);
                  }}
                  className="rounded-xl border border-white/15 bg-black/40 px-2.5 py-2 text-xs text-zinc-300"
                />
              </div>

              <input
                type="text"
                value={prodDesc}
                onChange={(e) => setProdDesc(e.target.value)}
                placeholder="Descripción corta (opcional)"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
              />
              <p className="text-[11px] text-zinc-400">
                Al subir una foto del ítem, se estampa automáticamente el logo
                del local en la esquina inferior derecha.
              </p>

              <button
                type="submit"
                disabled={busy}
                className="btn-pandapay-primary w-full cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold text-white"
              >
                Agregar consumición
              </button>
            </form>
          </GlassCard>
        </div>
      )}

      <GlassCard className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">
            Menú de Consumiciones ({products.length})
          </h2>
          <StatusBadge label="Barra" tone="orange" />
        </div>

        <div className="space-y-2.5">
          {products.length === 0 ? (
            <p className="text-xs text-zinc-400">
              Todavía no cargaste consumiciones para este boliche.
            </p>
          ) : (
            products.map((prod) => (
              <div
                key={prod.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5"
              >
                <div className="flex items-center gap-3">
                  {prod.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={prod.image_url}
                      alt={prod.name}
                      className="h-12 w-12 rounded-xl object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 text-xs text-zinc-400">
                      Foto
                    </div>
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-white">{prod.name}</p>
                      {prod.category_id && (
                        <StatusBadge
                          label={
                            categoryNameById.get(prod.category_id) ?? "Categoría"
                          }
                          tone="neutral"
                        />
                      )}
                      <StatusBadge
                        label={prod.is_available ? "Disponible" : "Pausado"}
                        tone={prod.is_available ? "success" : "warning"}
                      />
                    </div>
                    <p className="font-mono text-xs text-[#FF8A3D]">
                      {formatMoneyArsFromCents(prod.price_cents)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(canEditPrices || canManageProducts) && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        value={editingPriceById[prod.id] ?? ""}
                        onChange={(e) =>
                          setEditingPriceById((prev) => ({
                            ...prev,
                            [prod.id]: e.target.value,
                          }))
                        }
                        className="w-24 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 font-mono text-xs text-white"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => updatePrice(prod.id)}
                        className="glass-pill cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#FF8A3D]"
                      >
                        Guardar $
                      </button>
                    </div>
                  )}

                  {canManageProducts && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => toggleAvailability(prod)}
                      className="glass-pill cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold text-zinc-200"
                    >
                      {prod.is_available ? "Pausar" : "Activar"}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </GlassCard>
    </div>
  );
}
