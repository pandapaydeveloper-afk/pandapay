/**
 * Tipos de dominio compartidos de PandaPay, alineados con las 20 entidades
 * definidas en supabase/migrations/0001..0005.
 */

export type GlobalRole = "superadmin" | "user";

export type VenueStatus = "active" | "suspended";

export type VenueRole = "owner" | "manager" | "bar_staff" | "door_staff";

export type StaffOperationalRole = "bar_staff" | "door_staff";

export type MembershipStatus = "active" | "suspended";

export type PermissionKey =
  | "sales.view"
  | "prices.edit"
  | "products.manage"
  | "presales.manage"
  | "tickets.manage"
  | "staff.manage"
  | "reports.view"
  | "audits.view";

export type PaymentMode = "split" | "centralized";

export type MpConsentStatus = "not_linked" | "pending" | "active" | "revoked";

export type PaymentModeRequestStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled";

export type EventReleaseMode = "weekly" | "advance";

export type EventStatus =
  | "draft"
  | "published"
  | "sold_out"
  | "finished"
  | "cancelled";

export type OrderStatus =
  | "pending"
  | "paid"
  | "failed"
  | "expired"
  | "refunded";

export type OrderItemType = "ticket" | "product";

export type QrPassType = "ticket" | "consumption";

export type QrPassStatus = "active" | "preparing" | "used" | "revoked" | "expired";

export type QrValidationResult =
  | "approved"
  | "preparing_started"
  | "preparing_cancelled"
  | "rejected_already_used"
  | "rejected_wrong_venue"
  | "rejected_wrong_role"
  | "rejected_invalid_time"
  | "rejected_revoked";

export type LedgerEntryType = "sale_credit" | "refund_debit" | "payout_debit";

export type SettlementStatus =
  | "settled_via_split"
  | "pending_transfer"
  | "transferred";

export type PayoutStatus = "pending" | "completed" | "cancelled";

export interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  age: number | null;
  dni: string | null;
  avatar_url: string | null;
  global_role: GlobalRole;
  is_internal_staff: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface GlobalSettings {
  id: 1;
  default_split_commission_bps: number;
  commercial_whatsapp_number: string | null;
  maintenance_mode: boolean;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export type TicketTierCategory = "general" | "vip";

export interface VenueSocialLinks {
  instagram?: string | null;
  tiktok?: string | null;
  facebook?: string | null;
  website?: string | null;
  whatsapp?: string | null;
}

export interface Venue {
  id: string;
  name: string;
  slug: string;
  venue_code: string;
  description: string | null;
  logo_url: string | null;
  cover_url: string | null;
  gallery_urls?: string[] | null;
  promo_video_url?: string | null;
  social_links?: VenueSocialLinks | null;
  carousel_autoplay?: boolean | null;
  carousel_interval_seconds?: number | null;
  sync_sales_with_schedule?: boolean | null;
  sync_staff_with_schedule?: boolean | null;
  address: string | null;
  city: string | null;
  status: VenueStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProductPresale {
  id: string;
  venue_id: string;
  product_id: string;
  title: string | null;
  discount_percent: number;
  starts_at: string;
  ends_at: string;
  max_units: number | null;
  units_reserved: number;
  units_sold: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface VenueSchedule {
  id: string;
  venue_id: string;
  day_of_week: number;
  open_time: string;
  close_time: string;
  closes_next_day: boolean;
  label: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface VenuePaymentSettings {
  venue_id: string;
  split_enabled: boolean;
  centralized_enabled: boolean;
  active_mode: PaymentMode;
  split_commission_bps: number;
  mp_collector_id: string | null;
  mp_split_consent_status: MpConsentStatus;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface VenuePaymentModeRequest {
  id: string;
  venue_id: string;
  previous_mode: PaymentMode;
  requested_mode: PaymentMode;
  requested_by: string;
  reason: string | null;
  status: PaymentModeRequestStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface VenueMembership {
  id: string;
  venue_id: string;
  profile_id: string;
  role: VenueRole;
  username: string | null;
  status: MembershipStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface QrPass {
  id: string;
  venue_id: string;
  order_id: string;
  order_item_id: string;
  buyer_id: string;
  pass_type: QrPassType;
  unit_index: number;
  total_units_in_item: number;
  label_snapshot: string;
  event_date_snapshot: string | null;
  entry_window_snapshot: string | null;
  token_hash: string;
  status: QrPassStatus;
  used_at: string | null;
  used_by_membership_id: string | null;
  created_at: string;
  updated_at: string;
}
