import "server-only";
import { cookies } from "next/headers";
import {
  getActiveVenueMembership,
  isSuperadminActor,
} from "@/lib/permissions/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { AuthenticatedActor } from "@/modules/auth/server";
import {
  buildPandaFallbackReply,
  PANDAPAY_SUPPORT_EMAIL,
  SUPPORT_ASSISTANT_NAME,
  type AdminContextSnapshot,
  type ClientContextSnapshot,
  type SupportAudience,
  type SupportChatMessage,
} from "@/modules/support/contracts";

export {
  buildPandaFallbackReply,
  PANDAPAY_SUPPORT_EMAIL,
  SUPPORT_ASSISTANT_NAME,
  type SupportAudience,
  type SupportChatMessage,
};

async function fetchClientContextSnapshot(
  actor: AuthenticatedActor,
): Promise<ClientContextSnapshot> {
  const admin = createSupabaseAdminClient();
  const [{ data: passes }, { data: orders }] = await Promise.all([
    admin
      .from("qr_passes")
      .select("status")
      .eq("buyer_id", actor.profile.id)
      .in("status", ["active", "preparing"]),
    admin
      .from("orders")
      .select("id, status, venues(name)")
      .eq("buyer_id", actor.profile.id)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);

  const activeQrCount = (passes ?? []).filter(
    (p) => p.status === "active",
  ).length;
  const preparingQrCount = (passes ?? []).filter(
    (p) => p.status === "preparing",
  ).length;
  const latestOrder = orders?.[0];
  const latestVenueRel = latestOrder?.venues as
    | { name?: string }
    | Array<{ name?: string }>
    | null;
  const latestVenueObj = Array.isArray(latestVenueRel)
    ? latestVenueRel[0]
    : latestVenueRel;

  return {
    firstName: (actor.profile.full_name ?? "").trim().split(/\s+/)[0] || "amigo",
    activeQrCount,
    preparingQrCount,
    latestOrderStatus: (latestOrder?.status as string | undefined) ?? null,
    latestOrderId: (latestOrder?.id as string | undefined) ?? null,
    latestOrderVenue: latestVenueObj?.name ?? null,
  };
}

async function resolveAdminVenueId(
  actor: AuthenticatedActor,
): Promise<string | null> {
  if (isSuperadminActor(actor.security)) {
    const cookieStore = await cookies();
    const fromCookie = cookieStore.get("pandapay_superadmin_venue_id")?.value;
    if (fromCookie) return fromCookie;

    const admin = createSupabaseAdminClient();
    const { data } = await admin
      .from("venues")
      .select("id")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    return (data?.id as string | undefined) ?? null;
  }

  const membership = actor.security.memberships.find(
    (m) => m.role === "owner" || m.role === "manager",
  );
  if (!membership) return null;
  const verified = getActiveVenueMembership(actor.security, membership.venue_id);
  return verified?.venue_id ?? null;
}

async function fetchAdminContextSnapshot(
  actor: AuthenticatedActor,
): Promise<AdminContextSnapshot | null> {
  const venueId = await resolveAdminVenueId(actor);
  if (!venueId) return null;

  const admin = createSupabaseAdminClient();
  const [
    { data: venue },
    { data: paySettings },
    { count: eventsCount },
    { count: productsCount },
    { count: schedulesCount },
  ] = await Promise.all([
    admin.from("venues").select("name, venue_code").eq("id", venueId).maybeSingle(),
    admin
      .from("venue_payment_settings")
      .select("payment_mode")
      .eq("venue_id", venueId)
      .maybeSingle(),
    admin
      .from("events")
      .select("id", { count: "exact", head: true })
      .eq("venue_id", venueId)
      .in("status", ["published", "sold_out"]),
    admin
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("venue_id", venueId)
      .eq("is_available", true),
    admin
      .from("venue_schedules")
      .select("id", { count: "exact", head: true })
      .eq("venue_id", venueId)
      .eq("is_active", true),
  ]);

  if (!venue) return null;

  return {
    venueName: venue.name as string,
    venueCode: venue.venue_code as string,
    paymentMode: paySettings?.payment_mode === "split" ? "split" : "centralized",
    activeEventsCount: eventsCount ?? 0,
    activeProductsCount: productsCount ?? 0,
    activeSchedulesCount: schedulesCount ?? 0,
  };
}

function buildSystemInstruction(params: {
  audience: SupportAudience;
  clientCtx?: ClientContextSnapshot;
  adminCtx?: AdminContextSnapshot | null;
}): string {
  const base = `Sos ${SUPPORT_ASSISTANT_NAME}, el asistente oficial de soporte técnico de PandaPay.
Respondé siempre en español rioplatense claro, amigable, conciso y preciso.
Preséntate o respondé con la identidad de PANDA cuando corresponda, sin inventar funcionalidades inexistentes.
Si el usuario necesita intervención manual (reembolsos, reclamos de cobro o incidentes técnicos complejos), indicale escribir a ${PANDAPAY_SUPPORT_EMAIL}.`;

  if (params.audience === "admin") {
    return `${base}

Estás ayudando a un ADMINISTRADOR / DUEÑO / ENCARGADO dentro del Panel del Boliche.
Contexto actual solo lectura del establecimiento:
- Boliche: ${params.adminCtx?.venueName ?? "Sin boliche activo"} (código staff: ${params.adminCtx?.venueCode ?? "N/A"})
- Modalidad de cobro actual: ${params.adminCtx?.paymentMode ?? "centralized"}
- Eventos activos: ${params.adminCtx?.activeEventsCount ?? 0}
- Productos activos: ${params.adminCtx?.activeProductsCount ?? 0}
- Horarios fijos activos: ${params.adminCtx?.activeSchedulesCount ?? 0}

Conocimiento real de PandaPay Admin:
- /admin/cortesias ("Dar Free"): permite otorgar entradas o consumiciones FREE ($0) directo a un usuario registrado por email o DNI, con control de cupo y auditoría.
- /admin/entradas: eventos puntuales, noches recurrentes, entradas General y VIP con cupo máximo, tandas de preventa y desbloqueo automático del QR 30 minutos antes del inicio.
- /admin/consumiciones y /admin/consumiciones/preventa: catálogo con marca de agua automática y descuentos % OFF con stock promocional.
- /admin/horarios: horarios semanales fijos con opción de sincronizar ventas y staff.
- /admin/equipo: alta de usuarios para Puerta (/staff/door, solo entradas) y Barra (/staff/bar, solo consumiciones) y permisos granulares de Encargados.
- /admin/finanzas: ventas brutas, aranceles reales de Mercado Pago, neto del boliche y solicitud de cambio entre Split 1:N y Cobro Centralizado (sujeta a aprobación del Superadmin).`;
  }

  return `${base}

Estás ayudando a un CLIENTE final de PandaPay.
Contexto actual solo lectura de su cuenta:
- Nombre: ${params.clientCtx?.firstName ?? "Cliente"}
- QRs activos: ${params.clientCtx?.activeQrCount ?? 0}
- QRs en preparación en barra: ${params.clientCtx?.preparingQrCount ?? 0}
- Última orden: ${params.clientCtx?.latestOrderStatus ?? "ninguna"}${params.clientCtx?.latestOrderVenue ? ` en ${params.clientCtx.latestOrderVenue}` : ""}

Conocimiento real de PandaPay Cliente:
- Descubrimiento en /explorar por lista o mapa cercano (PostGIS) y compra de entradas + consumiciones con Mercado Pago (o confirmación directa cuando el total es $0 FREE).
- 1 unidad comprada = 1 código QR individual en /mis-qr agrupado por boliche y usable offline en PWA.
- Las entradas se desbloquean recién 30 minutos antes de la apertura de puertas.
- En barra, cada consumición trae un PIN de 3 dígitos; al escanearla aparece "Preparando" con Panda Bartender hasta que el bartender confirma la entrega física (o cancela sin anular el QR).`;
}

/**
 * Ejecuta una consulta de soporte técnico con PANDA usando Gemini en servidor
 * y fallback inteligente basado en el estado real de la cuenta/boliche.
 */
export async function askPandaSupportAssistant(params: {
  actor: AuthenticatedActor;
  audience: SupportAudience;
  messages: SupportChatMessage[];
}): Promise<{ reply: string; poweredBy: "gemini" | "assistant_rules" }> {
  const cleanMessages = params.messages
    .slice(-10)
    .map((m) => ({
      role: m.role,
      content: m.content.trim().slice(0, 1200),
    }))
    .filter((m) => m.content.length > 0);

  const lastUserMessage =
    [...cleanMessages].reverse().find((m) => m.role === "user")?.content ?? "";

  const clientCtx =
    params.audience === "client"
      ? await fetchClientContextSnapshot(params.actor)
      : undefined;
  const adminCtx =
    params.audience === "admin"
      ? await fetchAdminContextSnapshot(params.actor)
      : undefined;

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      reply: buildPandaFallbackReply({
        audience: params.audience,
        userMessage: lastUserMessage,
        clientCtx,
        adminCtx,
      }),
      poweredBy: "assistant_rules",
    };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 14000);

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: buildSystemInstruction({
                  audience: params.audience,
                  clientCtx,
                  adminCtx,
                }),
              },
            ],
          },
          contents: cleanMessages.map((msg) => ({
            role: msg.role === "assistant" ? "model" : "user",
            parts: [{ text: msg.content }],
          })),
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 600,
          },
        }),
      },
    );
    clearTimeout(timeout);

    if (response.ok) {
      const data = (await response.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const aiText = data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim();

      if (aiText) {
        return { reply: aiText, poweredBy: "gemini" };
      }
    }
  } catch {
    // Fallback resiliente si la red o Gemini fallan
  }

  return {
    reply: buildPandaFallbackReply({
      audience: params.audience,
      userMessage: lastUserMessage,
      clientCtx,
      adminCtx,
    }),
    poweredBy: "assistant_rules",
  };
}
