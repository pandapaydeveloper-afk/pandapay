export const SUPPORT_ASSISTANT_NAME = "PANDA";
export const PANDAPAY_SUPPORT_EMAIL = "contacto@paypanda.online";
export const SUPPORT_CHAT_TTL_MS = 10 * 60 * 1000;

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

type SupportTopic =
  | "courtesy_free"
  | "payments_mp"
  | "staff_access"
  | "scanner_camera"
  | "schedules"
  | "ticketing"
  | "catalog_presales"
  | "bar_pin"
  | "qr_missing"
  | "profile_dni"
  | "login_password"
  | "map_venues"
  | "thanks"
  | "human_help"
  | "general";

function detectTopic(
  rawText: string,
  audience: SupportAudience,
): SupportTopic {
  const text = rawText.toLowerCase();

  if (
    /gracias|genial|perfecto|buenisimo|buenísimo|listo|chau|nos vemos|joya/.test(
      text,
    ) &&
    text.length < 60
  ) {
    return "thanks";
  }

  if (
    /humano|persona|reclamo|whatsapp|soporte directo|atencion directa/.test(
      text,
    )
  ) {
    return "human_help";
  }

  if (audience === "admin") {
    if (/free|cortes|invitad|lista|regal/.test(text)) return "courtesy_free";
    if (/escan|camara|cámara|zoom|lector/.test(text)) return "scanner_camera";
    if (
      /mercado pago|split|centraliz|liquid|comisi|arancel|cobro|plata|transferencia|cbu/.test(
        text,
      )
    ) {
      return "payments_mp";
    }
    if (/staff|puerta|barra|equipo|permiso|encargado|mozo|bartender/.test(text)) {
      return "staff_access";
    }
    if (/horario|abre|cierra|franja|sincroniz/.test(text)) return "schedules";
    if (/entrada|tanda|preventa|vip|cupo|recurrente|desbloque/.test(text)) {
      return "ticketing";
    }
    if (/producto|trago|precio|carrusel|foto|video|marca de agua|red/.test(text)) {
      return "catalog_presales";
    }
    return "general";
  }

  if (
    /contraseña|password|clave|google|facebook|apple|verific|sesion|sesión|entrar|login|cuenta/.test(
      text,
    )
  ) {
    return "login_password";
  }
  if (/dni|edad|nombre|apellido|perfil|mis datos/.test(text)) {
    return "profile_dni";
  }
  if (/pin|barra|trago|consumici|preparando|bartender|cancel/.test(text)) {
    return "bar_pin";
  }
  if (/qr|entrada|desbloque|30 min|no veo|no aparece|lleg/.test(text)) {
    return "qr_missing";
  }
  if (/pago|mercado|compra|rechaz|reembols|devol|pendiente|tarjeta/.test(text)) {
    return "payments_mp";
  }
  if (/mapa|cerca|ubicaci|gps|boliche|abierto|horario|donde queda/.test(text)) {
    return "map_venues";
  }
  return "general";
}

function isFollowUpMessage(text: string): boolean {
  const clean = text.trim().toLowerCase();
  return (
    clean.length <= 45 &&
    /^(y |como|cómo|donde|dónde|cuando|cuándo|por que|por qué|y si|no funciona|no me deja|no pude|sigue igual|mas detalle|más detalle|explica|si|sí|ok|dale|bueno|cual|cuál)/.test(
      clean,
    )
  );
}

export function buildPandaFallbackReply(params: {
  audience: SupportAudience;
  userMessage: string;
  messages?: SupportChatMessage[];
  alreadyGreeted?: boolean;
  clientCtx?: ClientContextSnapshot;
  adminCtx?: AdminContextSnapshot | null;
}): string {
  const history = params.messages ?? [
    { role: "user", content: params.userMessage },
  ];
  const alreadyGreeted =
    params.alreadyGreeted ?? history.some((m) => m.role === "assistant");

  const directTopic = detectTopic(params.userMessage, params.audience);
  let activeTopic: SupportTopic = directTopic;

  const isFollowUp =
    directTopic === "general" &&
    (isFollowUpMessage(params.userMessage) || history.length > 2);

  if (directTopic === "general" && history.length > 1) {
    // Priorizar el último mensaje del usuario para mantener el hilo real de su consulta
    for (let i = history.length - 2; i >= 0; i -= 1) {
      const prev = history[i];
      if (!prev || prev.role !== "user") continue;
      const inferred = detectTopic(prev.content, params.audience);
      if (inferred !== "general" && inferred !== "thanks") {
        activeTopic = inferred;
        break;
      }
    }
  }

  const personName =
    params.audience === "admin"
      ? (params.adminCtx?.ownerFirstName ?? "")
      : (params.clientCtx?.firstName ?? "");
  const namePrefix = personName ? `${personName}, ` : "";
  const intro = alreadyGreeted
    ? namePrefix
    : `¡Hola${personName ? ` ${personName}` : ""}! Soy **${SUPPORT_ASSISTANT_NAME}**. `;

  if (activeTopic === "thanks") {
    return `${namePrefix}¡de nada! Si te surge otra consulta en cualquier momento avisame por acá.`;
  }

  if (activeTopic === "human_help") {
    return `${intro}podés comunicarte directo con nuestro equipo escribiendo a **${PANDAPAY_SUPPORT_EMAIL}** (contanos tu email de cuenta y detalle del caso para responderte más rápido).`;
  }

  if (params.audience === "admin") {
    const venueLabel = params.adminCtx
      ? `**${params.adminCtx.venueName}** (código \`${params.adminCtx.venueCode}\`)`
      : "tu boliche";

    if (activeTopic === "courtesy_free") {
      if (isFollowUp) {
        return `${namePrefix}tené en cuenta que el invitado ya tiene que haber creado su cuenta en PandaPay (para encontrarlo por **email** o **DNI**). Una vez que tocás **Emitir QRs FREE ahora** en \`/admin/cortesias\`, sus pases aparecen al instante en **Mis QRs** y quedan registrados en **Auditoría**.`;
      }
      return `${intro}para dar **Entradas o Consumiciones FREE** en ${venueLabel}:\n\n1. Entrá a **Dar Free** en el menú superior (\`/admin/cortesias\`).\n2. Elegí **Entrada FREE** o **Consumición FREE** y seleccioná el ítem.\n3. Ingresá el **email o DNI** del cliente registrado, la cantidad y tocá **Emitir QRs FREE ahora**.`;
    }

    if (activeTopic === "payments_mp") {
      if (isFollowUp) {
        return `${namePrefix}para cambiar de modalidad entrá a **Finanzas** (\`/admin/finanzas\`), seleccioná la modalidad deseada y enviá la solicitud: queda pendiente de aprobación por seguridad y sigue activa la anterior hasta confirmarse. Si querés acelerar el cambio o consultar una liquidación, escribí a **${PANDAPAY_SUPPORT_EMAIL}**.`;
      }
      const modeText = params.adminCtx
        ? `${venueLabel} opera hoy en **${
            params.adminCtx.paymentMode === "split"
              ? "Split 1:N"
              : "Cobro Centralizado"
          }**. `
        : "";
      return `${intro}${modeText}En **Finanzas** (\`/admin/finanzas\`) ves ventas brutas, aranceles reales de Mercado Pago y tu neto:\n- **Split 1:N**: Mercado Pago distribuye los fondos automáticamente según tu comisión.\n- **Cobro Centralizado**: PandaPay recauda con 0% de comisión propia y registra transferencias manuales con comprobante.`;
    }

    if (activeTopic === "staff_access") {
      if (isFollowUp) {
        return `${namePrefix}el personal ingresa en \`/staff/login\` poniendo el código **${
          params.adminCtx?.venueCode ?? "del boliche"
        }**, su usuario (sin \`@\`) y la contraseña que creaste en \`/admin/equipo\`. Si olvidaron la clave, podés restablecerla o crearles un usuario nuevo desde esa misma pantalla.`;
      }
      return `${intro}para dar de alta personal en ${venueLabel}:\n1. Entrá a **Equipo** (\`/admin/equipo\`).\n2. Creá usuarios para **Puerta** (solo escanea entradas) o **Barra** (solo entrega tragos con PIN).\n3. Si agregás un **Encargado**, marcá exactamente los permisos por checkbox.`;
    }

    if (activeTopic === "scanner_camera") {
      return `${intro}al abrir **Activar cámara QR** en \`/staff/door\` o \`/staff/bar\`, la cámara se abre en pantalla completa con zoom fijo \`1x\`. Si el navegador bloquea la cámara, revisá los permisos de cámara del sitio y usá el campo manual debajo como respaldo.`;
    }

    if (activeTopic === "schedules") {
      return `${intro}en **Horarios** (\`/admin/horarios\`) configurás días y franjas (ej. sábados 01:00 a 05:30). Podés activar la sincronización automática con ventas en barra y turnos de staff para que fuera de horario quede bloqueado (excepto preventas anticipadas).`;
    }

    if (activeTopic === "ticketing") {
      return `${intro}en **Entradas** (\`/admin/entradas\`) podés crear eventos puntuales o plantillas semanales, separar categorías **General** y **VIP** con cupo máximo y definir tandas de preventa. El QR del cliente se desbloquea automáticamente 30 minutos antes de abrir puertas.`;
    }

    if (activeTopic === "catalog_presales") {
      return `${intro}desde **Consumiciones** (\`/admin/consumiciones\`) subís productos con marca de agua automática del logo, definís precios (incluso \`$0 FREE\`), en **Preventa Barra** configurás descuentos \`% OFF\` y en **Boliche / Carrusel** cargás fotos, video promocional y redes sociales.`;
    }

    return `${intro}no llegué a identificar qué necesitás de **${params.adminCtx?.venueName ?? "tu boliche"}**. Contame si tu consulta es sobre **pases FREE**, **Mercado Pago / Finanzas**, **usuarios de Puerta y Barra**, **entradas/horarios** o **cámara escáner**, así te guío paso a paso.`;
  }

  const c = params.clientCtx;
  if (activeTopic === "login_password") {
    if (isFollowUp) {
      return `${namePrefix}si iniciaste registro con correo y no recibiste el mail de verificación, revisá la carpeta de **Spam** o probá entrar desde **Ya sos usuario → Enlace mágico** (o con el botón de **Google**) para entrar directo sin contraseña.`;
    }
    return `${intro}podés entrar con **Google**, **Facebook**, tu **correo y contraseña** o **Enlace mágico al correo** desde \`/login\`. Si olvidaste tu clave, usá la pestaña **Ya sos usuario → Enlace mágico** para acceder sin contraseña.`;
  }

  if (activeTopic === "profile_dni") {
    return `${intro}para actualizar tu **Nombre completo, Edad (+18) o DNI**, abrí **Mi cuenta → Datos personales**, editá los campos y tocá **Guardar cambios**. Es obligatorio tener estos datos completos para validar tus QRs en puerta y barra.`;
  }

  if (activeTopic === "bar_pin") {
    if (isFollowUp) {
      return `${namePrefix}si ya mostraste el QR en una barra pero todavía no te prepararon el trago y querés pedirlo en otra barra, pedile al bartender que toque **Cancelar entrega**: tu QR vuelve a quedar activo al instante sin consumirse.`;
    }
    return `${intro}para retirar tu trago en barra:\n1. Abrí el pase en **Mis QRs** o dentro del boliche para ver el **QR + PIN de 3 dígitos**.\n2. Al escanearlo, tu pantalla pasa a **Preparando** con Panda Bartender.\n3. Confirmale el **PIN de 3 dígitos** al bartender cuando te entrega el trago.`;
  }

  if (activeTopic === "qr_missing") {
    if (isFollowUp) {
      return `${namePrefix}recordá dos cosas clave: las **entradas** se desbloquean recién **30 minutos antes** de que empiece el evento (antes ves la hora exacta de desbloqueo), y si pagaste recién en Mercado Pago, recargá **Mis QRs** para sincronizar la aprobación.`;
    }
    const summary = c
      ? `Hoy tenés **${c.activeQrCount} QR(s) activos**${
          c.preparingQrCount > 0 ? ` y **${c.preparingQrCount} en preparación**` : ""
        }${
          c.latestOrderStatus
            ? `. Tu última orden${c.latestOrderVenue ? ` en ${c.latestOrderVenue}` : ""} figura como **${c.latestOrderStatus}**`
            : ""
        }. `
      : "";
    return `${intro}${summary}Cada entrada o trago comprado genera 1 QR individual en **Mis QRs** (agrupado por boliche). Si tu entrada aún no muestra el código, se desbloquea 30 minutos antes del inicio.`;
  }

  if (activeTopic === "payments_mp") {
    if (isFollowUp) {
      return `${namePrefix}si Mercado Pago ya te debitó el pago pero tu orden sigue \`pending\` después de abrir **Mis QRs**, escribinos a **${PANDAPAY_SUPPORT_EMAIL}** con tu email y el número de operación para revisarlo de inmediato.`;
    }
    const orderInfo = c?.latestOrderId
      ? `Tu última orden es \`${c.latestOrderId.slice(0, 8)}...\` (estado: **${c.latestOrderStatus ?? "desconocido"}**). `
      : "";
    return `${intro}${orderInfo}Podés ver el detalle de cada compra en **Mis compras** (\`/mis-compras\`). Al aprobarse en Mercado Pago se emiten tus QRs en **Mis QRs** automáticamente.`;
  }

  if (activeTopic === "map_venues") {
    return `${intro}en **Explorar** (\`/explorar\`) podés alternar entre la lista de **Boliches** y el **Mapa**, tocar **Usar mi ubicación** para ordenar por cercanía y entrar al perfil de cada boliche para ver horarios de apertura, fotos y precios.`;
  }

  return `${intro}contame qué duda puntual tenés (por ejemplo: **no veo mi QR**, **cómo usar el PIN en barra**, **un pago en Mercado Pago**, **horarios del boliche** o **tu contraseña/DNI**) así seguimos paso a paso.`;
}
