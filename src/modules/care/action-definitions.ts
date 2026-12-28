import { z } from "zod";
import { concernCategories } from "../concerns/categories";
import {
  accuracyField,
  latitudeField,
  longitudeField,
} from "../safety/location";
import { patientReasons, providerReasons } from "../requests/validation";
const uuid = z.uuid(),
  nullableUuid = z.preprocess(
    (v) => (v === "" || v === undefined ? null : v),
    uuid.nullable(),
  );
const text = (min = 0, max = 500) => z.string().trim().min(min).max(max);
const flag = z.preprocess(
  (v) => v === "on" || v === "true" || v === true,
  z.boolean(),
);
const number = (min: number, max: number) =>
  z.coerce.number().int().min(min).max(max);
/** Whole rupees from a form, stored in minor units (paisa); empty or 0 means none. */
const rupees = (min: number, max: number) =>
  z
    .preprocess(
      (v) => (v === "" || v === undefined || v === null ? null : v),
      z.coerce.number().int().min(min).max(max).nullable(),
    )
    .transform((v) => (v ? v * 100 : null));
const date = z.iso.date();
const timestamp = z.string().datetime({ offset: true });
export const definitions: Record<
  string,
  { schema: z.ZodType; rpc: string; tab: string }
> = {
  provider: {
    schema: z.object({
      p_name: text(2, 100),
      p_qualifications: text(3, 2000),
      p_experience: number(0, 70),
      p_specialisation: text(0, 200),
      p_areas: z.array(text(2, 100)).min(1).max(20),
      p_bio: text(0, 2000),
      p_phone: z.string().regex(/^\+?[0-9 ()-]{7,25}$/),
      p_services: z.array(uuid).min(1),
      p_gender: z.enum(["Female", "Male"]),
    }),
    rpc: "save_provider",
    tab: "profile",
  },
  registration: {
    schema: z.object({ p_cnic: text(0, 25), p_number: text(0, 40) }),
    rpc: "save_registration",
    tab: "profile",
  },
  review_document: {
    schema: z.object({
      p_credential: uuid,
      p_accept: flag,
      p_note: z.preprocess(
        (v) => (v === "" || v === undefined ? null : v),
        text(0, 500).nullable(),
      ),
    }),
    rpc: "review_document",
    tab: "providers",
  },
  check_registration: {
    schema: z.object({
      p_provider: uuid,
      p_item: z.enum(["number", "cnic"]),
      p_checked: flag,
    }),
    rpc: "check_registration",
    tab: "providers",
  },
  emergency_contact: {
    schema: z.object({
      p_position: number(1, 2),
      p_name: text(0, 100),
      p_relationship: text(0, 50),
      p_phone: text(0, 25),
      p_delete: flag,
    }),
    rpc: "save_emergency_contact",
    tab: "profile",
  },
  verify: {
    schema: z.object({
      p_provider: uuid,
      p_status: z.enum([
        "Verified",
        "Rejected",
        "Suspended",
        "Resubmission Required",
      ]),
      p_reason: text(3),
    }),
    rpc: "verify_provider",
    tab: "providers",
  },
  availability: {
    schema: z.object({
      p_id: nullableUuid,
      p_start: timestamp,
      p_end: timestamp,
      p_delete: flag,
    }),
    rpc: "save_availability",
    tab: "schedule",
  },
  timeoff: {
    schema: z.object({
      p_id: nullableUuid,
      p_start: timestamp,
      p_end: timestamp,
      p_reason: text(),
      p_delete: flag,
    }),
    rpc: "manage_time_off",
    tab: "schedule",
  },
  assign: {
    schema: z.object({ p_booking: uuid, p_provider: uuid, p_reason: text(3) }),
    rpc: "assign_booking",
    tab: "bookings",
  },
  reassign: {
    schema: z.object({ p_booking: uuid, p_reason: text(3) }),
    rpc: "require_reassignment",
    tab: "bookings",
  },
  reschedule: {
    schema: z.object({
      p_booking: uuid,
      p_start: timestamp,
      p_reason: text(3),
    }),
    rpc: "reschedule_booking",
    tab: "bookings",
  },
  start: {
    schema: z.object({
      p_booking: uuid,
      p_lat: latitudeField,
      p_lng: longitudeField,
      p_accuracy: accuracyField,
    }),
    rpc: "start_visit",
    tab: "bookings",
  },
  complete: {
    schema: z.object({
      p_booking: uuid,
      p_observations: text(3, 10000),
      p_patient_report: text(0, 10000),
      p_notes: text(0, 10000),
      p_mobility: z.preprocess(
        (v) => (v === "" ? null : v),
        number(0, 1440).nullable(),
      ),
      p_lat: latitudeField,
      p_lng: longitudeField,
      p_accuracy: accuracyField,
    }),
    rpc: "complete_visit",
    tab: "records",
  },
  amend: {
    schema: z.object({
      p_record: uuid,
      p_content: text(3, 10000),
      p_reason: text(3),
    }),
    rpc: "amend_record",
    tab: "records",
  },
  service: {
    schema: z.object({
      p_id: nullableUuid,
      p_name: text(3, 100),
      p_category: z.enum(["nurse", "physiotherapist"]),
      p_description: text(10, 2000),
      p_duration: number(15, 480),
      // Typed in whole rupees, stored in minor units (paisa).
      p_price: number(0, 1000000).transform((v) => v * 100),
      p_currency: z.string().regex(/^[A-Z]{3}$/),
      p_active: flag,
    }),
    rpc: "save_service",
    tab: "services",
  },
  account: {
    schema: z.object({ p_user: uuid, p_active: flag }),
    rpc: "set_account_active",
    tab: "users",
  },
  // Frees a mobile number typed by mistake on someone else's account (migration 061).
  "free-mobile": {
    schema: z.object({ p_user: uuid }),
    rpc: "admin_free_mobile",
    tab: "users",
  },
  settings: {
    schema: z.object({
      p_timezone: z.enum(["Asia/Karachi", "UTC", "Asia/Dubai"]),
      p_currency: z.string().regex(/^[A-Z]{3}$/),
      p_buffer: number(0, 180),
      p_cutoff: number(0, 168),
      p_expiry: flag,
      p_mfa: flag,
      p_window: number(1, 72),
      p_lead: number(1, 48),
    }),
    rpc: "save_settings",
    tab: "settings",
  },
  // Brand and features (migration 058).
  brand: {
    schema: z.object({
      p_name: text(2, 40).regex(
        /^[^<>{}\\]+$/,
        "Use letters, numbers and simple punctuation in the name.",
      ),
      p_tagline: text(0, 80).regex(
        /^[^<>{}\\]*$/,
        "Use plain words in the tagline.",
      ),
      p_theme: z.enum([
        "emerald",
        "ocean",
        "plum",
        "rose",
        "teal",
        "amber",
        "slate",
      ]),
      p_support_email: z.union([
        z.literal(""),
        z.email("Enter a valid support email.").max(120),
      ]),
      p_support_phone: z.union([
        z.literal(""),
        z
          .string()
          .trim()
          .regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a valid support phone number."),
      ]),
      p_organisation_name: z.union([
        z.literal(""),
        text(2, 100).regex(
          /^[^<>{}\\]+$/,
          "Use plain words in the organisation name.",
        ),
      ]),
      p_organisation_address: z.union([
        z.literal(""),
        text(5, 200).regex(/^[^<>{}\\]+$/, "Use plain words in the address."),
      ]),
      p_notice: z.union([
        z.literal(""),
        text(3, 200).regex(/^[^<>{}\\]+$/, "Use plain words in the notice."),
      ]),
    }),
    rpc: "save_brand",
    tab: "brand",
  },
  "brand-features": {
    schema: z.object({
      p_family: flag,
      p_tracking: flag,
      p_chat: flag,
      p_open_requests: flag,
      p_courses: flag,
      p_supplies: flag,
      p_wellbeing: flag,
      p_reviews: flag,
      p_signup_patients: flag,
      p_signup_professionals: flag,
    }),
    rpc: "save_features",
    tab: "brand",
  },
  "brand-logo-clear": {
    schema: z.object({}),
    rpc: "clear_brand_logo",
    tab: "brand",
  },
  commission: {
    schema: z.object({
      p_percent: z.coerce.number().min(0).max(50).multipleOf(0.01),
      p_starts_at: timestamp.nullable(),
      p_reason: text(3, 300),
    }),
    rpc: "schedule_commission",
    tab: "payouts",
  },
  "commission-cancel": {
    schema: z.object({ p_id: uuid }),
    rpc: "cancel_commission_change",
    tab: "payouts",
  },
  refund: {
    schema: z.object({ p_payment: uuid, p_note: text(3, 500) }),
    rpc: "refund_payment",
    tab: "payments",
  },
  // Direct payments (migration 055).
  mark_paid: {
    schema: z.object({
      p_booking: uuid,
      p_method: z.enum(["Easypaisa", "JazzCash", "Bank transfer", "Cash"]),
      p_reference: z.preprocess(
        (v) => (typeof v === "string" && v.trim() === "" ? null : v),
        text(3, 60).nullable(),
      ),
    }),
    rpc: "mark_paid",
    tab: "bookings",
  },
  received: {
    schema: z.object({
      p_booking: uuid,
      p_method: z.enum(["Easypaisa", "JazzCash", "Bank transfer", "Cash"]),
    }),
    rpc: "confirm_received",
    tab: "bookings",
  },
  "owner-account": {
    schema: z.object({
      p_id: nullableUuid,
      p_kind: z.enum(["Easypaisa", "JazzCash", "Bank account"]),
      p_title: text(2, 100),
      p_number: text(6, 40),
      p_bank: text(0, 80),
      p_iban: text(0, 40),
      p_active: flag,
    }),
    rpc: "save_owner_account",
    tab: "collections",
  },
  "commission-decide": {
    schema: z.object({
      p_payment: uuid,
      p_approve: flag,
      p_note: text(0, 300),
    }),
    rpc: "decide_commission",
    tab: "collections",
  },
  "commission-waive": {
    schema: z.object({ p_earning: uuid, p_reason: text(3, 300) }),
    rpc: "waive_commission",
    tab: "collections",
  },
  "commission-pause": {
    schema: z.object({ p_after: number(1, 20) }),
    rpc: "set_commission_pause",
    tab: "collections",
  },
  // Supplies used in a visit (migration 056): a direct patient-professional deal, no commission.
  "supplies-preference": {
    schema: z.object({
      p_booking: uuid,
      p_own: flag,
      p_note: z.preprocess(
        (v) => (typeof v === "string" && v.trim() === "" ? null : v),
        text(1, 300).nullable(),
      ),
    }),
    rpc: "set_supplies_preference",
    tab: "bookings",
  },
  "supplies-estimate": {
    schema: z.object({ p_booking: uuid, p_amount: rupees(0, 50000) }),
    rpc: "set_supplies_estimate",
    tab: "bookings",
  },
  "supply-add": {
    schema: z.object({
      p_booking: uuid,
      p_name: text(0, 80),
      p_quantity: number(1, 50),
      p_unit_price: rupees(1, 50000).pipe(z.number()),
      p_guide: nullableUuid,
      p_in_person: flag,
    }),
    rpc: "add_supply",
    tab: "bookings",
  },
  "supply-remove": {
    schema: z.object({ p_item: uuid }),
    rpc: "remove_supply",
    tab: "bookings",
  },
  "supply-agree": {
    schema: z.object({ p_item: uuid }),
    rpc: "agree_supply_in_person",
    tab: "bookings",
  },
  "supplies-approve": {
    schema: z.object({ p_booking: uuid }),
    rpc: "approve_supplies",
    tab: "bookings",
  },
  "supply-question": {
    schema: z.object({ p_item: uuid, p_reason: text(3, 300) }),
    rpc: "question_supply",
    tab: "bookings",
  },
  "supply-guide": {
    schema: z.object({
      p_id: nullableUuid,
      p_name: text(2, 80),
      p_min: rupees(1, 50000).pipe(z.number()),
      p_max: rupees(1, 50000).pipe(z.number()),
      p_active: flag,
    }),
    rpc: "save_supply_guide",
    tab: "collections",
  },
  cash: {
    schema: z.object({ p_booking: uuid }),
    rpc: "record_cash",
    tab: "bookings",
  },
  payout: {
    schema: z.object({ p_provider: uuid, p_reference: text(3, 100) }),
    rpc: "record_payout",
    tab: "payouts",
  },
  payout_account: {
    schema: z.object({
      p_method: z.enum(["Bank transfer", "JazzCash", "Easypaisa", "Raast"]),
      p_title: text(2, 100),
      p_number: text(5, 40),
    }),
    rpc: "save_payout_account",
    tab: "earnings",
  },
  review: {
    schema: z.object({
      p_booking: uuid,
      p_rating: number(1, 5),
      p_comment: text(0, 2000),
    }),
    rpc: "submit_review",
    tab: "reviews",
  },
  moderate: {
    schema: z.object({ p_review: uuid, p_visible: flag, p_reason: text(3) }),
    rpc: "moderate_review",
    tab: "reviews",
  },
  support: {
    schema: z.object({
      p_booking: nullableUuid,
      p_subject: text(3, 150),
      p_message: text(5, 5000),
    }),
    rpc: "create_support",
    tab: "support",
  },
  reply: {
    schema: z.object({
      p_request: uuid,
      p_body: text(3, 5000),
      p_status: z.enum(["Open", "In review", "Resolved"]),
    }),
    rpc: "reply_support",
    tab: "support",
  },
  report: {
    schema: z.object({ p_patient: uuid, p_from: date, p_to: date }),
    rpc: "create_report",
    tab: "reports",
  },
  report_review: {
    schema: z.object({ p_report: uuid }),
    rpc: "review_report",
    tab: "reports",
  },
  revoke: {
    schema: z.object({ p_share: uuid }),
    rpc: "revoke_share",
    tab: "reports",
  },
  // Optional SRS roles (migration 039): a patient shares a reviewed report with a doctor's account.
  share_doctor: {
    schema: z.object({
      p_report: uuid,
      p_email: z.email().max(254),
      p_days: number(1, 30),
    }),
    rpc: "share_report_with_doctor",
    tab: "reports",
  },
  revoke_doctor_share: {
    schema: z.object({ p_share: uuid }),
    rpc: "revoke_doctor_share",
    tab: "reports",
  },
  "account-role": {
    schema: z.object({
      p_user: uuid,
      p_role: z.enum(["patient", "doctor", "owner"]),
    }),
    rpc: "set_account_role",
    tab: "users",
  },
  read: {
    schema: z.object({ p_id: uuid }),
    rpc: "mark_notification_read",
    tab: "notifications",
  },
  queue: {
    schema: z.object({ p_booking: uuid }),
    rpc: "queue_booking",
    tab: "bookings",
  },
  cancel: {
    schema: z.object({ p_booking: uuid, p_reason: text(3) }),
    rpc: "cancel_booking",
    tab: "bookings",
  },
  accept: {
    schema: z.object({ p_booking: uuid, p_supplies: rupees(0, 50000) }),
    rpc: "accept_visit",
    tab: "bookings",
  },
  decline: {
    schema: z.object({ p_booking: uuid, p_reason: text(3) }),
    rpc: "decline_booking",
    tab: "bookings",
  },
  choose: {
    schema: z.object({ p_booking: uuid, p_provider: uuid }),
    rpc: "choose_provider",
    tab: "bookings",
  },
  accept_course: {
    schema: z.object({ p_course: uuid }),
    rpc: "accept_course",
    tab: "courses",
  },
  decline_course: {
    schema: z.object({ p_course: uuid, p_reason: text(3) }),
    rpc: "decline_course",
    tab: "courses",
  },
  offer_course: {
    schema: z.object({ p_course: uuid, p_provider: uuid, p_reason: text(3) }),
    rpc: "offer_course",
    tab: "courses",
  },
  choose_course: {
    schema: z.object({ p_course: uuid, p_provider: uuid }),
    rpc: "choose_course_provider",
    tab: "courses",
  },
  cancel_course: {
    schema: z.object({ p_course: uuid, p_reason: text(3) }),
    rpc: "cancel_course",
    tab: "courses",
  },
  report_concern: {
    schema: z.object({
      p_category: z.enum(concernCategories),
      p_description: text(10, 2000),
      p_booking: nullableUuid,
      p_course: nullableUuid,
      p_thread: nullableUuid,
    }),
    rpc: "report_concern",
    tab: "support",
  },
  update_concern: {
    schema: z.object({
      p_report: uuid,
      p_status: z.enum(["In review", "Resolved", "Dismissed"]),
      p_outcome: text(0, 1000),
    }),
    rpc: "update_concern",
    tab: "concerns",
  },
  concern_note: {
    schema: z.object({ p_report: uuid, p_body: text(3, 2000) }),
    rpc: "add_concern_note",
    tab: "concerns",
  },
  // Open requests, offers and the cancellation policy (migrations 032-033). Prices in minor units.
  offer: {
    schema: z.object({
      p_booking: uuid,
      p_price: number(10000, 100000000),
      p_note: text(0, 200),
      p_supplies: rupees(0, 50000),
    }),
    rpc: "offer_visit",
    tab: "bookings",
  },
  "withdraw-offer": {
    schema: z.object({ p_booking: uuid }),
    rpc: "withdraw_offer",
    tab: "bookings",
  },
  "choose-offer": {
    schema: z.object({ p_offer: uuid }),
    rpc: "choose_offer",
    tab: "bookings",
  },
  repost: {
    schema: z.object({ p_booking: uuid, p_price: number(10000, 100000000) }),
    rpc: "repost_request",
    tab: "bookings",
  },
  "care-team": {
    schema: z.object({ p_booking: uuid }),
    rpc: "hand_to_care_team",
    tab: "bookings",
  },
  "cancel-visit": {
    schema: z.object({
      p_booking: uuid,
      p_reason_code: z.enum([
        ...new Set([...patientReasons, ...providerReasons]),
      ] as [string, ...string[]]),
      p_note: text(0, 300),
    }),
    rpc: "cancel_visit",
    tab: "bookings",
  },
  "lift-pause": {
    schema: z.object({ p_provider: uuid, p_reason: text(3, 300) }),
    rpc: "lift_pause",
    tab: "requests",
  },
  "request-policy": {
    schema: z.object({
      p_open_request_minutes: number(10, 240),
      p_min_notice_minutes: number(30, 2880),
      p_open_request_lead_minutes: number(15, 720),
      p_price_band_min_percent: number(10, 100),
      p_price_band_max_percent: number(100, 400),
      p_patient_free_cancel_hours: number(0, 72),
      p_late_cancel_fee_percent: number(0, 100),
      p_provider_strike_hours: number(0, 72),
      p_strike_limit: number(1, 20),
      p_strike_window_days: number(1, 365),
      p_pause_days: number(1, 90),
    }),
    rpc: "save_request_policy",
    tab: "settings",
  },
};
