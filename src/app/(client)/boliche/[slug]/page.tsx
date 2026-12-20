import { notFound } from "next/navigation";
import type { WalletQrPassItem } from "@/app/api/client/my-qrs/route";
import {
  VenueDetailClient,
  type ClientCategoryItem,
  type ClientEventItem,
  type ClientProductItem,
} from "@/components/client/VenueDetailClient";
import type { PublicVenueScheduleItem } from "@/components/client/VenueProfileBanner";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAuthenticatedActor } from "@/modules/auth/server";
import {
  calculateDiscountedPriceCents,
  getRemainingPresaleUnits,
  pickBestActivePresale,
} from "@/modules/catalog/presales";
import { getBuyerQrWalletItems } from "@/modules/qr/wallet";
import { getAvailablePresaleStock } from "@/modules/ticketing/contracts";
import { selectActivePresaleBatch } from "@/modules/ticketing/recurrence";
import { computeTierRemainingCapacity } from "@/modules/ticketing/tier-capacity";
import { isVenueOpenAt } from "@/modules/venues/schedules";
import type { ProductPresale, TicketTierCategory } from "@/types/domain";

export default async function VenuePublicDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    return (
      <p className="text-sm text-zinc-300">
        Configurá Supabase para explorar boliches.
      </p>
    );
  }

  const actorPromise = getAuthenticatedActor();

  const fullSelect =
    "id, name, city, address, description, logo_url, cover_url, gallery_urls, promo_video_url, social_links, carousel_autoplay, carousel_interval_seconds, sync_sales_with_schedule, status";
  const midSelect =
    "id, name, city, address, description, logo_url, cover_url, gallery_urls, promo_video_url, social_links, status";
  const fallbackSelect =
    "id, name, city, address, description, logo_url, cover_url, status";

  const { data: initialVenue, error: venueErr } = await supabase
    .from("venues")
    .select(fullSelect)
    .eq("slug", slug)
    .eq("status", "active")
    .maybeSingle();

  let venue: Record<string, unknown> | null = initialVenue as Record<
    string,
    unknown
  > | null;

  if (venueErr && !venue) {
    const midRes = await supabase
      .from("venues")
      .select(midSelect)
      .eq("slug", slug)
      .eq("status", "active")
      .maybeSingle();
    if (midRes.data) {
      venue = {
        ...midRes.data,
        carousel_autoplay: true,
        carousel_interval_seconds: 4,
        sync_sales_with_schedule: false,
      };
    } else {
      const fallbackRes = await supabase
        .from("venues")
        .select(fallbackSelect)
        .eq("slug", slug)
        .eq("status", "active")
        .maybeSingle();
      venue = fallbackRes.data
        ? {
            ...fallbackRes.data,
            gallery_urls: [],
            promo_video_url: null,
            social_links: {},
            carousel_autoplay: true,
            carousel_interval_seconds: 4,
            sync_sales_with_schedule: false,
          }
        : null;
    }
  }

  if (!venue) notFound();

  const venueId = venue.id as string;
  const todayIso = new Date().toISOString().slice(0, 10);

  const [
    { data: eventsData },
    ticketTypesRes,
    { data: batchesData },
    { data: categoriesData },
    { data: productsData },
    presalesRes,
    schedulesRes,
    initialVenuePasses,
  ] = await Promise.all([
    supabase
      .from("events")
      .select("id, title, event_date, doors_open_at, doors_close_at")
      .eq("venue_id", venueId)
      .in("status", ["published", "sold_out"])
      .gte("event_date", todayIso)
      .order("event_date", { ascending: true }),
    supabase
      .from("ticket_types")
      .select(
        "id, event_id, name, tier_category, total_capacity, entry_valid_from, entry_valid_until",
      )
      .eq("venue_id", venueId)
      .eq("is_active", true),
    supabase
      .from("presale_batches")
      .select(
        "id, ticket_type_id, name, batch_order, price_cents, stock_total, stock_reserved, stock_sold, starts_at, ends_at, is_active",
      )
      .eq("venue_id", venueId)
      .eq("is_active", true),
    supabase
      .from("product_categories")
      .select("id, name")
      .eq("venue_id", venueId)
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("products")
      .select("id, category_id, name, description, image_url, price_cents")
      .eq("venue_id", venueId)
      .eq("is_available", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("product_presales")
      .select("*")
      .eq("venue_id", venueId)
      .eq("is_active", true),
    supabase
      .from("venue_schedules")
      .select("id, day_of_week, open_time, close_time, closes_next_day, label")
      .eq("venue_id", venueId)
      .eq("is_active", true)
      .order("day_of_week", { ascending: true })
      .order("open_time", { ascending: true }),
    actorPromise.then(
      (actor): Promise<WalletQrPassItem[]> =>
        actor
          ? getBuyerQrWalletItems(actor.profile.id, { venueId })
          : Promise.resolve([]),
    ),
  ]);

  let ticketTypesData = ticketTypesRes.data as Array<Record<string, unknown>> | null;
  if (ticketTypesRes.error && !ticketTypesData) {
    const fallbackTt = await supabase
      .from("ticket_types")
      .select("id, event_id, name, total_capacity, entry_valid_from, entry_valid_until")
      .eq("venue_id", venueId)
      .eq("is_active", true);
    ticketTypesData = (fallbackTt.data ?? []) as Array<Record<string, unknown>>;
  }

  const allBatchesByTicketType = new Map<
    string,
    {
      batchId: string;
      ticketTypeId: string;
      venueId: string;
      name: string;
      batchOrder: number;
      priceCents: number;
      stockTotal: number;
      stockReserved: number;
      stockSold: number;
      startsAt: string;
      endsAt: string;
      isActive: boolean;
    }[]
  >();

  for (const b of batchesData ?? []) {
    const ttId = b.ticket_type_id as string;
    const list = allBatchesByTicketType.get(ttId) ?? [];
    list.push({
      batchId: b.id as string,
      ticketTypeId: ttId,
      venueId,
      name: b.name as string,
      batchOrder: b.batch_order as number,
      priceCents: b.price_cents as number,
      stockTotal: b.stock_total as number,
      stockReserved: b.stock_reserved as number,
      stockSold: b.stock_sold as number,
      startsAt: b.starts_at as string,
      endsAt: b.ends_at as string,
      isActive: b.is_active as boolean,
    });
    allBatchesByTicketType.set(ttId, list);
  }

  const events: ClientEventItem[] = (eventsData ?? []).map((ev) => {
    const tts = (ticketTypesData ?? [])
      .filter((tt) => tt.event_id === ev.id)
      .map((tt) => {
        const tierBatches = allBatchesByTicketType.get(tt.id as string) ?? [];
        const active = selectActivePresaleBatch(tierBatches);
        const totalCapacity = Number(tt.total_capacity ?? 0);
        const tierRemaining = computeTierRemainingCapacity(
          totalCapacity,
          tierBatches.map((b) => ({
            stock_reserved: b.stockReserved,
            stock_sold: b.stockSold,
          })),
        );
        const batchAvailable = active ? getAvailablePresaleStock(active) : 0;
        const effectiveStock = Math.min(batchAvailable, tierRemaining);

        return {
          id: tt.id as string,
          name: tt.name as string,
          tier_category:
            tt.tier_category === "vip"
              ? ("vip" as TicketTierCategory)
              : ("general" as TicketTierCategory),
          total_capacity: totalCapacity,
          tier_remaining_capacity: tierRemaining,
          entry_valid_from: tt.entry_valid_from as string,
          entry_valid_until: tt.entry_valid_until as string,
          activeBatch: active
            ? {
                id: active.batchId,
                name: active.name,
                price_cents: active.priceCents,
                available_stock: effectiveStock,
              }
            : null,
        };
      });

    return {
      id: ev.id as string,
      title: ev.title as string,
      event_date: ev.event_date as string,
      doors_open_at: ev.doors_open_at as string,
      doors_close_at: ev.doors_close_at as string,
      ticketTypes: tts,
    };
  });

  const activePresales = (
    presalesRes.error ? [] : (presalesRes.data ?? [])
  ) as ProductPresale[];

  const products: ClientProductItem[] = (productsData ?? []).map((prod) => {
    const bestPresale = pickBestActivePresale(
      activePresales,
      prod.id as string,
    );
    const regularPriceCents = prod.price_cents as number;
    return {
      id: prod.id as string,
      category_id: (prod.category_id as string | null) ?? null,
      name: prod.name as string,
      description: (prod.description as string | null) ?? null,
      image_url: (prod.image_url as string | null) ?? null,
      price_cents: regularPriceCents,
      activePresale: bestPresale
        ? {
            id: bestPresale.id,
            title: bestPresale.title,
            discount_percent: bestPresale.discount_percent,
            discounted_price_cents: calculateDiscountedPriceCents(
              regularPriceCents,
              bestPresale.discount_percent,
            ),
            ends_at: bestPresale.ends_at,
            remaining_units: getRemainingPresaleUnits(bestPresale),
          }
        : null,
    };
  });

  const schedules = (
    schedulesRes.error ? [] : (schedulesRes.data ?? [])
  ) as PublicVenueScheduleItem[];

  const isOpenNow = isVenueOpenAt(
    schedules.map((s) => ({
      dayOfWeek: s.day_of_week,
      openTime: s.open_time,
      closeTime: s.close_time,
      closesNextDay: s.closes_next_day,
      isActive: true,
    })),
  );

  return (
    <VenueDetailClient
      venue={{
        id: venueId,
        name: venue.name as string,
        city: (venue.city as string | null) ?? null,
        address: (venue.address as string | null) ?? null,
        description: (venue.description as string | null) ?? null,
        logo_url: (venue.logo_url as string | null) ?? null,
        cover_url: (venue.cover_url as string | null) ?? null,
        gallery_urls: Array.isArray(venue.gallery_urls)
          ? (venue.gallery_urls as string[])
          : [],
        promo_video_url: (venue.promo_video_url as string | null) ?? null,
        social_links:
          venue.social_links && typeof venue.social_links === "object"
            ? (venue.social_links as Record<string, string | null>)
            : {},
        carousel_autoplay:
          typeof venue.carousel_autoplay === "boolean"
            ? venue.carousel_autoplay
            : true,
        carousel_interval_seconds:
          typeof venue.carousel_interval_seconds === "number"
            ? venue.carousel_interval_seconds
            : 4,
        sync_sales_with_schedule: Boolean(venue.sync_sales_with_schedule),
        isOpenNow,
        schedules,
      }}
      events={events}
      categories={(categoriesData ?? []) as ClientCategoryItem[]}
      products={products}
      initialVenuePasses={initialVenuePasses}
    />
  );
}
