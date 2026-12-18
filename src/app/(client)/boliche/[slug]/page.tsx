import { notFound } from "next/navigation";
import {
  VenueDetailClient,
  type ClientCategoryItem,
  type ClientEventItem,
  type ClientProductItem,
} from "@/components/client/VenueDetailClient";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAvailablePresaleStock } from "@/modules/ticketing/contracts";
import { selectActivePresaleBatch } from "@/modules/ticketing/recurrence";

export default async function ClientVenueDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) notFound();

  const { data: venue } = await supabase
    .from("venues")
    .select("id, name, city, address, description, cover_url, status")
    .eq("slug", slug)
    .eq("status", "active")
    .maybeSingle();

  if (!venue) notFound();

  const todayIso = new Date().toISOString().slice(0, 10);

  const [
    { data: eventsData },
    { data: ticketTypesData },
    { data: batchesData },
    { data: categoriesData },
    { data: productsData },
  ] = await Promise.all([
    supabase
      .from("events")
      .select("id, title, event_date, doors_open_at, doors_close_at")
      .eq("venue_id", venue.id)
      .in("status", ["published", "sold_out"])
      .gte("event_date", todayIso)
      .order("event_date", { ascending: true }),
    supabase
      .from("ticket_types")
      .select("id, event_id, name, entry_valid_from, entry_valid_until")
      .eq("venue_id", venue.id)
      .eq("is_active", true),
    supabase
      .from("presale_batches")
      .select(
        "id, ticket_type_id, name, batch_order, price_cents, stock_total, stock_reserved, stock_sold, starts_at, ends_at, is_active",
      )
      .eq("venue_id", venue.id)
      .eq("is_active", true),
    supabase
      .from("product_categories")
      .select("id, name")
      .eq("venue_id", venue.id)
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("products")
      .select("id, category_id, name, description, image_url, price_cents")
      .eq("venue_id", venue.id)
      .eq("is_available", true)
      .order("sort_order", { ascending: true }),
  ]);

  const batchesByTicketType = new Map<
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
    const list = batchesByTicketType.get(ttId) ?? [];
    list.push({
      batchId: b.id as string,
      ticketTypeId: ttId,
      venueId: venue.id as string,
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
    batchesByTicketType.set(ttId, list);
  }

  const events: ClientEventItem[] = (eventsData ?? []).map((ev) => {
    const tts = (ticketTypesData ?? [])
      .filter((tt) => tt.event_id === ev.id)
      .map((tt) => {
        const active = selectActivePresaleBatch(
          batchesByTicketType.get(tt.id as string) ?? [],
        );
        return {
          id: tt.id as string,
          name: tt.name as string,
          entry_valid_from: tt.entry_valid_from as string,
          entry_valid_until: tt.entry_valid_until as string,
          activeBatch: active
            ? {
                id: active.batchId,
                name: active.name,
                price_cents: active.priceCents,
                available_stock: getAvailablePresaleStock(active),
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

  return (
    <VenueDetailClient
      venue={{
        id: venue.id as string,
        name: venue.name as string,
        city: (venue.city as string | null) ?? null,
        address: (venue.address as string | null) ?? null,
        description: (venue.description as string | null) ?? null,
        cover_url: (venue.cover_url as string | null) ?? null,
      }}
      events={events}
      categories={(categoriesData ?? []) as ClientCategoryItem[]}
      products={(productsData ?? []) as ClientProductItem[]}
    />
  );
}
