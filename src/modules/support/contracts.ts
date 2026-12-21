export const SUPPORT_ASSISTANT_NAME = "PANDA";
export const PANDAPAY_SUPPORT_EMAIL = "contacto@paypanda.online";

export type SupportAudience = "client" | "admin";

export interface SupportChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ClientContextSnapshot {
  firstName: string;
  activeQrCount: number;
  preparingQrCount: number;
  latestOrderStatus: string | null;
  latestOrderId: string | null;
  latestOrderVenue: string | null;
}

export interface AdminContextSnapshot {
  ownerFirstName: string;
  venueName: string;
  venueCode: string;
  paymentMode: "split" | "centralized";
  activeEventsCount: number;
  activeProductsCount: number;
  activeSchedulesCount: number;
}

export function extractFirstName(
  fullName?: string | null,
  fallback = "",
): string {
  const clean = (fullName ?? "").trim();
  if (!clean) return fallback;
  return clean.split(/\s+/)[0] ?? fallback;
}

export function buildPandaFallbackReply(params: {
  audience: SupportAudience;
  userMessage: string;
  alreadyGreeted?: boolean;
  clientCtx?: ClientContextSnapshot;
  adminCtx?: AdminContextSnapshot | null;
}): string {
  const text = params.userMessage.toLowerCase();
  const alreadyGreeted = Boolean(params.alreadyGreeted);

  if (params.audience === "admin") {
    const ownerName = params.adminCtx?.ownerFirstName || "";
    const ownerTag = ownerName ? `${ownerName}, ` : "";
    const venueLabel = params.adminCtx
      ? `**${params.adminCtx.venueName}** (código \`${params.adminCtx.venueCode}\`)`
      : "tu boliche";
    const intro = alreadyGreeted
      ? ownerName
        ? `${ownerName}, `
        : ""
      : `¡Hola${ownerName ? ` ${ownerName}` : ""}! Soy ${SUPPORT_ASSISTANT_NAME}. `;

    if (text.includes("free") || text.includes("cortes")) {
      return `${intro}Para dar **Entradas o Consumiciones FREE** en ${venueLabel}:\n\n1. Entrá a la pestaña **Dar Free** en el menú superior (\`/admin/cortesias\`).\n2. Elegí **Entrada FREE** o **Consumición FREE** y seleccioná el ítem.\n3. Ingresá el **email o DNI** del cliente registrado en PandaPay, la cantidad y tocá **Emitir QRs FREE ahora**.\n\nEl cliente recibe los QRs al instante en **Mis QRs** y queda auditado sin costo.`;
    }

    if (
      text.includes("mercado pago") ||
      text.includes("split") ||
      text.includes("centraliz") ||
      text.includes("liquid") ||
      text.includes("cobro") ||
      text.includes("plata")
    ) {
      const modeText = params.adminCtx
        ? `Actualmente ${venueLabel} opera en modalidad **${
            params.adminCtx.paymentMode === "split"
              ? "Split 1:N"
              : "Cobro Centralizado"
          }**. `
        : "";
      return `${intro}${modeText}En **Finanzas** (\`/admin/finanzas\`) ves ventas brutas, aranceles reales de Mercado Pago, comisiones y el neto del boliche.\n\n- **Split 1:N**: Mercado Pago distribuye los fondos automáticamente según la comisión configurada.\n- **Cobro Centralizado**: PandaPay recauda con 0% de comisión propia y se registran transferencias manuales con comprobante.\n\nSi necesitás cambiar de modalidad o tenés dudas de liquidación, ${ownerTag}podés solicitar el cambio desde **Finanzas** o escribir a ${PANDAPAY_SUPPORT_EMAIL}.`;
    }

    if (
      text.includes("staff") ||
      text.includes("puerta") ||
      text.includes("barra") ||
      text.includes("equipo")
    ) {
      return `${intro}Para configurar personal en ${venueLabel}:\n\n1. Andá a **Equipo** (\`/admin/equipo\`) y creá usuarios para **Puerta** o **Barra** (o Encargado con permisos por checkbox).\n2. El staff inicia sesión en \`/staff/login\` usando el código del boliche${
        params.adminCtx ? ` (**${params.adminCtx.venueCode}**)` : ""
      }, su usuario y contraseña.\n3. **Puerta** solo escanea entradas y **Barra** solo entrega consumiciones confirmando el PIN de 3 dígitos.`;
    }

    if (
      text.includes("horario") ||
      text.includes("entrada") ||
      text.includes("preventa") ||
      text.includes("vip") ||
      text.includes("carrusel")
    ) {
      return `${intro}En tu panel de ${venueLabel} tenés:\n- **Entradas** (\`/admin/entradas\`): fechas puntuales, noches recurrentes, categorías General/VIP con cupo máximo y desbloqueo del QR 30 min antes.\n- **Horarios** (\`/admin/horarios\`): franjas fijas semanales sincronizables con ventas y staff.\n- **Carrusel** (\`/admin/carrusel\`): galería, autoplay y lightbox.\n- **Consumiciones & Preventa Barra**: catálogo con marca de agua automática y promos % OFF.`;
    }

    return `${intro}En **${params.adminCtx?.venueName ?? "tu boliche"}** tenés **${params.adminCtx?.activeEventsCount ?? 0} evento(s)** activos, **${params.adminCtx?.activeProductsCount ?? 0} producto(s)** en carta y modalidad **${
      params.adminCtx?.paymentMode === "split" ? "Split 1:N" : "Centralizado"
    }**.\n\nPodés consultarme sobre cómo **dar pases FREE**, configurar **Mercado Pago / Finanzas**, crear **usuarios de Puerta y Barra** o armar **tandas y horarios**. Si necesitás atención humana directa, escribí a ${PANDAPAY_SUPPORT_EMAIL}.`;
  }

  const c = params.clientCtx;
  const clientName = c?.firstName || "";
  const intro = alreadyGreeted
    ? clientName
      ? `${clientName}, `
      : ""
    : `¡Hola${clientName ? ` ${clientName}` : ""}! Soy **${SUPPORT_ASSISTANT_NAME}**. `;

  if (text.includes("pin") || text.includes("barra") || text.includes("trago")) {
    return `${intro}para retirar tus consumiciones en barra:\n1. Entrá al boliche o a **Mis QRs** y tocá tu consumición para ver el **QR + PIN de 3 dígitos**.\n2. Cuando el bartender lo escanea, tu pantalla muestra **Preparando** con la ficha de Panda Bartender.\n3. Decile el PIN de 3 dígitos al retirar. Si cambiás de barra antes de recibirlo, el bartender puede cancelar la entrega sin perder tu QR.`;
  }

  if (
    text.includes("qr") ||
    text.includes("entrada") ||
    text.includes("desbloque") ||
    text.includes("no veo")
  ) {
    const summary = c
      ? `Hoy tenés **${c.activeQrCount} QR(s) activos**${
          c.preparingQrCount > 0 ? ` y **${c.preparingQrCount} en preparación**` : ""
        }${
          c.latestOrderStatus
            ? `. Tu última orden${c.latestOrderVenue ? ` en ${c.latestOrderVenue}` : ""} figura como **${c.latestOrderStatus}**`
            : ""
        }.`
      : "";
    return `${intro}${summary}\n\nTené en cuenta que:\n- Cada entrada o trago genera **1 QR individual** en **Mis QRs**.\n- Las **entradas** se desbloquean automáticamente **30 minutos antes** de la apertura de puertas del evento.\n- Si acabás de pagar con Mercado Pago y no impactó todavía, abrí **Mis compras** o **Mis QRs** para sincronizar tu orden.`;
  }

  if (
    text.includes("pago") ||
    text.includes("mercado") ||
    text.includes("compra") ||
    text.includes("reembols")
  ) {
    const orderInfo = c?.latestOrderId
      ? `Tu última orden registrada es \`${c.latestOrderId.slice(0, 8)}...\` (estado: **${c.latestOrderStatus ?? "desconocido"}**). `
      : "";
    return `${intro}${orderInfo}Podés revisar tus comprobantes y estados en **Mis compras** (\`/mis-compras\`).\n\nSi Mercado Pago te aprobó un cobro y seguís sin ver el pase después de entrar a **Mis QRs**, escribinos a ${PANDAPAY_SUPPORT_EMAIL} indicando tu email y te ayudamos al instante.`;
  }

  return `${intro}tenés **${c?.activeQrCount ?? 0} QR(s) disponibles** en tu billetera. Puedo ayudarte con tus **entradas y desbloqueo 30m antes**, el **PIN de 3 dígitos en barra**, **compras con Mercado Pago** o tu perfil (Nombre, Edad y DNI).\n\n¿Qué duda tenés ahora? Si necesitás ayuda humana directa, escribí a ${PANDAPAY_SUPPORT_EMAIL}.`;
}
