import {
  CourtesyManager,
  type CourtesyHistoryRow,
  type CourtesyProductOption,
  type CourtesyTicketOption,
} from "@/components/admin/CourtesyManager";
import { hasVenuePermission } from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireVenueAdminContext } from "@/modules/auth/server";
import { computeTierRemainingCapacity } from "@/modules/ticketing/tier-capacity";

export default async function AdminCortesiasPage() {
  const { actor, venue } = await requireVenueAdminContext();

  const canGrantTickets =
    hasVenuePermission(actor.security, venue.id, "tickets.manage") ||
    hasVenuePermission(actor.security, venue.id, "presales.manage");
  const canGrantDrinks =
    hasVenuePermission(actor.security, venue.id, "products.manage") ||
    hasVenuePermission(actor.security, venue.id, "prices.edit");

  const admin = createSupabaseAdminClient();
  const todayIso = new Date().toISOString().slice(0, 10);

  const [{ data: events }, { data: ticketTypes }, { data: batches }, { data: products }, { data: history }] =
    await Promise.all([
      admin
        .from("events")
        .select("id, title, event_date")
        .eq("venue_id", venue.id)
        .in("status", ["published", "sold_out"])
        .gte("event_date", todayIso)
        .order("event_date", { ascending: true }),
      admin
        .from("ticket_types")
        .select("id, event_id, name, total_capacity")
        .eq("venue_id", venue.id)
        .eq("is_active", true),
      admin
        .from("presale_batches")
        .select(
          "id, ticket_type_id, name, stock_total, stock_reserved, stock_sold, is_active",
        )
        .eq("venue_id", venue.id)
        .eq("is_active", true),
      admin
        .from("products")
        .select("id, name")
        .eq("venue_id", venue.id)
        .eq("is_available", true)
        .order("sort_order", { ascending: true }),
      admin
        .from("audit_logs")
        .select("id, created_at, after_data")
        .eq("venue_id", venue.id)
        .eq("action", "courtesy_free_granted")
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

  const eventById = new Map(
    (events ?? []).map((e) => [
      e.id as string,
      { title: e.title as string, eventDate: e.event_date as string },
    ]),
  );

  const batchesByTierId = new Map<
    string,
    Array<{ stock_reserved: number; stock_sold: number }>
  >();
  for (const b of batches ?? []) {
    const ttId = b.ticket_type_id as string;
    const list = batchesByTierId.get(ttId) ?? [];
    list.push({
      stock_reserved: Number(b.stock_reserved ?? 0),
      stock_sold: Number(b.stock_sold ?? 0),
    });
    batchesByTierId.set(ttId, list);
  }

  const tierById = new Map<
    string,
    { eventId: string; name: string; remaining: number }
  >();
  for (const tt of ticketTypes ?? []) {
    const tierBatches = batchesByTierId.get(tt.id as string) ?? [];
    const remaining = computeTierRemainingCapacity(
      Number(tt.total_capacity ?? 0),
      tierBatches,
    );
    tierById.set(tt.id as string, {
      eventId: tt.event_id as string,
      name: tt.name as string,
      remaining,
    });
  }

  const ticketOptions: CourtesyTicketOption[] = [];
  for (const b of batches ?? []) {
    const tier = tierById.get(b.ticket_type_id as string);
    if (!tier) continue;
    const ev = eventById.get(tier.eventId);
    if (!ev) continue;
    const batchAvail = Math.max(
      0,
      Number(b.stock_total ?? 0) -
        Number(b.stock_reserved ?? 0) -
        Number(b.stock_sold ?? 0),
    );
    const availableStock = Math.min(batchAvail, tier.remaining);
    if (availableStock <= 0) continue;

    ticketOptions.push({
      batchId: b.id as string,
      label: `${ev.title} (${ev.eventDate}) • ${tier.name} — ${b.name as string}`,
      availableStock,
    });
  }

  const productOptions: CourtesyProductOption[] = (products ?? []).map((p) => ({
    id: p.id as string,
    name: p.name as string,
  }));

  return (
    <CourtesyManager
      venueId={venue.id}
      canGrantTickets={canGrantTickets}
      canGrantDrinks={canGrantDrinks}
      ticketOptions={ticketOptions}
      productOptions={productOptions}
      initialHistory={(history ?? []) as CourtesyHistoryRow[]}
    />
  );
}
