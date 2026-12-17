import type { PaymentMode, VenuePaymentSettings } from "@/types/domain";

export interface PaymentModeExplanation {
  mode: PaymentMode;
  title: string;
  shortTag: string;
  howItWorks: string;
  whereMoneyEnters: string;
  howFundsDistribute: string;
  whatChargesApply: string;
  howVenueReceivesMoney: string;
}

/**
 * Documentación funcional clara mostrada en el panel del dueño para cada modalidad.
 */
export const PAYMENT_MODE_EXPLANATIONS: Record<
  PaymentMode,
  PaymentModeExplanation
> = {
  split: {
    mode: "split",
    title: "Modalidad A — Split Payments 1:N",
    shortTag: "Distribución automática vía Mercado Pago",
    howItWorks:
      "Cada venta conecta automáticamente la cuenta de PandaPay (participante principal) con la cuenta vinculada de tu boliche (participante secundario con Split Consent activo).",
    whereMoneyEnters:
      "Los fondos ingresan directamente a través del flujo Split 1:N de Mercado Pago al momento de la compra.",
    howFundsDistribute:
      "Mercado Pago distribuye automáticamente la operación entre PandaPay y tu boliche según las reglas vigentes de su integración Split.",
    whatChargesApply:
      "Se aplica la comisión porcentual de PandaPay configurada para tu boliche más los aranceles y cargos propios de Mercado Pago según los importes reales informados por la pasarela.",
    howVenueReceivesMoney:
      "Tu boliche recibe su parte directamente en su propia cuenta de Mercado Pago conforme a los plazos de acreditación configurados.",
  },
  centralized: {
    mode: "centralized",
    title: "Modalidad B — Cobro Centralizado",
    shortTag: "0 % comisión PandaPay • Transferencia manual < 24 h",
    howItWorks:
      "Las compras ingresan a la cuenta centralizada de Mercado Pago de PandaPay y se registran automáticamente en el libro contable de tu boliche.",
    whereMoneyEnters:
      "El importe abonado por el cliente ingresa íntegramente en la cuenta administrada por PandaPay.",
    howFundsDistribute:
      "PandaPay concilia cada operación con los datos reales devueltos por Mercado Pago para reflejar ventas brutas, aranceles descontados y neto a transferir.",
    whatChargesApply:
      "La comisión propia de PandaPay es del 0 %. Se descuentan únicamente los aranceles y cargos reales informados por Mercado Pago.",
    howVenueReceivesMoney:
      "El Superadministrador realiza y registra manualmente la transferencia del saldo neto al boliche dentro de las 24 horas posteriores a la venta, adjuntando referencia y comprobante.",
  },
};

export interface ModeChangeEvaluation {
  allowed: boolean;
  reason?: string;
}

/**
 * Valida si un dueño puede solicitar el cambio hacia una modalidad destino.
 * El cambio nunca se activa automáticamente: requiere aprobación de Superadmin.
 */
export function evaluatePaymentModeChangeRequest(
  settings: Pick<
    VenuePaymentSettings,
    "active_mode" | "split_enabled" | "centralized_enabled"
  >,
  requestedMode: PaymentMode,
  hasPendingRequest: boolean,
): ModeChangeEvaluation {
  if (hasPendingRequest) {
    return {
      allowed: false,
      reason:
        "Ya existe una solicitud de cambio pendiente de aprobación por el Superadministrador.",
    };
  }

  if (settings.active_mode === requestedMode) {
    return {
      allowed: false,
      reason: "La modalidad solicitada ya se encuentra activa actualmente.",
    };
  }

  if (requestedMode === "split" && !settings.split_enabled) {
    return {
      allowed: false,
      reason:
        "Split Payments 1:N no está habilitado para este boliche. Contactá al equipo comercial por WhatsApp.",
    };
  }

  if (requestedMode === "centralized" && !settings.centralized_enabled) {
    return {
      allowed: false,
      reason:
        "Cobro Centralizado no está habilitado para este boliche. Contactá al equipo comercial por WhatsApp.",
    };
  }

  return { allowed: true };
}

/**
 * Construye el enlace de WhatsApp comercial usando el número configurado
 * (sin inventar números en código).
 */
export function buildCommercialWhatsappHref(
  configuredNumber: string | null,
  venueName: string,
  venueCode?: string,
): string | null {
  if (!configuredNumber) return null;
  const cleanDigits = configuredNumber.replace(/\D/g, "");
  if (cleanDigits.length < 8 || cleanDigits.length > 15) return null;

  const venueLabel = venueCode ? `${venueName} (${venueCode})` : venueName;
  const text = encodeURIComponent(
    `Hola equipo PandaPay, soy administrador de ${venueLabel} y tengo una consulta comercial sobre modalidades de cobro.`,
  );
  return `https://wa.me/${cleanDigits}?text=${text}`;
}
