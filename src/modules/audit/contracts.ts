import type { PaymentMode, PaymentModeRequestStatus } from "@/types/domain";

export interface AuditLogInput {
  venueId: string | null;
  actorProfileId: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  beforeData?: Record<string, unknown> | null;
  afterData?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

/**
 * Construye el payload auditable obligatorio para solicitudes y resoluciones de modalidad de cobro.
 */
export function buildPaymentModeAuditPayload(params: {
  venueId: string;
  requestId: string;
  actorProfileId: string;
  actorRole: "owner" | "superadmin";
  previousMode: PaymentMode;
  requestedMode: PaymentMode;
  status: PaymentModeRequestStatus;
  reviewNote?: string | null;
}): AuditLogInput {
  return {
    venueId: params.venueId,
    actorProfileId: params.actorProfileId,
    actorRole: params.actorRole,
    action: `payment_mode_change_${params.status}`,
    entityType: "venue_payment_mode_requests",
    entityId: params.requestId,
    beforeData: { active_mode: params.previousMode },
    afterData: {
      previous_mode: params.previousMode,
      requested_mode: params.requestedMode,
      status: params.status,
      review_note: params.reviewNote ?? null,
    },
  };
}
