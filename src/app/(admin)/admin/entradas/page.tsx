import {
  TicketingManager,
  type BatchRow,
  type EventRow,
  type TemplateRow,
  type TicketTypeRow,
} from "@/components/admin/TicketingManager";
import { hasVenuePermission } from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireVenueAdminContext } from "@/modules/auth/server";

export default async function AdminEntradasPage() {
  const { actor, venue } = await requireVenueAdminContext();

  const canManageTickets = hasVenuePermission(
    actor.security,
    venue.id,
    "tickets.manage",
  );
  const canManagePresales =
    canManageTickets ||
    hasVenuePermission(actor.security, venue.id, "presales.manage");

  if (!canManageTickets && !canManagePresales) {
    return (
      <p className="text-sm text-zinc-300">
        No tenés permisos para gestionar entradas ni preventas.
      </p>
    );
  }

  const admin = createSupabaseAdminClient();
  const [{ data: templates }, { data: events }, { data: ticketTypes }, { data: batches }] =
    await Promise.all([
      admin
        .from("event_templates")
        .select("*")
        .eq("venue_id", venue.id)
        .order("created_at", { ascending: false }),
      admin
        .from("events")
        .select("*")
        .eq("venue_id", venue.id)
        .order("event_date", { ascending: true }),
      admin
        .from("ticket_types")
        .select("*")
        .eq("venue_id", venue.id),
      admin
        .from("presale_batches")
        .select("*")
        .eq("venue_id", venue.id)
        .order("batch_order", { ascending: true }),
    ]);

  const batchesByTicketType = new Map<string, BatchRow[]>();
  for (const b of (batches ?? []) as BatchRow[]) {
    const list = batchesByTicketType.get(b.ticket_type_id) ?? [];
    list.push(b);
    batchesByTicketType.set(b.ticket_type_id, list);
  }

  const ticketTypesByEvent = new Map<string, TicketTypeRow[]>();
  for (const tt of (ticketTypes ?? []) as Omit<TicketTypeRow, "batches">[]) {
    const list = ticketTypesByEvent.get(tt.event_id) ?? [];
    list.push({
      ...tt,
      batches: batchesByTicketType.get(tt.id) ?? [],
    });
    ticketTypesByEvent.set(tt.event_id, list);
  }

  const composedEvents: EventRow[] = (
    (events ?? []) as Omit<EventRow, "ticketTypes">[]
  ).map((ev) => ({
    ...ev,
    ticketTypes: ticketTypesByEvent.get(ev.id) ?? [],
  }));

  return (
    <TicketingManager
      venueId={venue.id}
      canManageTickets={canManageTickets}
      canManagePresales={canManagePresales}
      templates={(templates ?? []) as TemplateRow[]}
      events={composedEvents}
    />
  );
}
