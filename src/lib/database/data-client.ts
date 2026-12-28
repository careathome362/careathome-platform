import type { QueryResultRow } from "pg";

export type QueryExecutor = (
  sql: string,
  values: unknown[],
) => Promise<{ rows: QueryResultRow[] }>;
type Result<T> = {
  data: T | null;
  error: { message: string } | null;
  count: number | null;
};
const tables = new Set([
  "profiles",
  "patient_profiles",
  "provider_profiles",
  "services",
  "settings",
  "credentials",
  "verification_history",
  "availability",
  "bookings",
  "booking_history",
  "booking_declines",
  "booking_offers",
  "care_courses",
  "concern_reports",
  "concern_notes",
  "audit_log",
  "provider_contacts",
  "provider_services",
  "time_off",
  "session_records",
  "record_amendments",
  "notifications",
  "payments",
  "gateway_payments",
  "payment_history",
  "earnings",
  "payouts",
  "reviews",
  "review_moderation",
  "support_requests",
  "support_replies",
  "reports",
  "report_shares",
  "report_doctor_shares",
  "report_access",
]);
const functions = new Set([
  "mark_paid",
  "confirm_received",
  "pay_details",
  "owner_accounts",
  "save_owner_account",
  "commission_dues",
  "commission_standing",
  "submit_commission",
  "attach_commission_proof",
  "commission_proof",
  "commission_payments",
  "decide_commission",
  "waive_commission",
  "commission_board",
  "unconfirmed_payments",
  "set_commission_pause",
  "my_data_export",
  "admin_erasure_requests",
  "admin_complete_erasure",
  "admin_refuse_erasure",
  "update_patient_profile",
  "request_booking",
  "queue_booking",
  "cancel_booking",
  "save_provider",
  "register_credential",
  "verify_provider",
  "save_availability",
  "manage_time_off",
  "assign_booking",
  "require_reassignment",
  "reschedule_booking",
  "start_visit",
  "complete_visit",
  "amend_record",
  "mark_notification_read",
  "save_service",
  "set_account_active",
  "save_settings",
  "prefer_provider",
  "accept_booking",
  "decline_booking",
  "choose_provider",
  "provider_requests",
  "course_schedule",
  "course_candidates",
  "course_conflicts",
  "request_course",
  "accept_course",
  "decline_course",
  "offer_course",
  "choose_course_provider",
  "cancel_course",
  "course_overview",
  "send_message",
  "chat_messages_for",
  "mark_chat_read",
  "chat_threads",
  "report_concern",
  "update_concern",
  "add_concern_note",
  "reported_chat",
  "save_home_location",
  "clear_home_location",
  "save_emergency_contact",
  "emergency_contacts_for",
  "my_emergency_contacts",
  "provider_profile",
  "provider_reviews",
  "provider_open_times",
  "save_wellbeing",
  "mark_all_notifications_read",
  "admin_bulk_support_status",
  "admin_search",
  "my_wellbeing",
  "my_wellbeing_sharing",
  "set_wellbeing_sharing",
  "clear_wellbeing",
  "patient_wellbeing_for",
  "visit_checks_for",
  "start_trip",
  "share_trip_position",
  "stop_trip",
  "trip_for",
  "commission_schedule",
  "schedule_commission",
  "cancel_commission_change",
  "current_commission",
  "invite_family",
  "set_family_level",
  "remove_family",
  "accept_family",
  "my_family",
  "family_i_follow",
  "family_visits",
  "family_notes",
  "raise_sos",
  "register_document",
  "review_document",
  "verification_checklist",
  "save_registration",
  "my_registration",
  "registration_for",
  "check_registration",
  "simulate_payment",
  "refund_payment",
  "start_payment",
  "finish_demo_payment",
  "record_cash",
  "payout_balances",
  // Open requests, offers and the cancellation policy (migrations 032-033).
  "post_open_request",
  "open_requests_for_me",
  "make_offer",
  "offer_visit",
  "accept_visit",
  "set_supplies_preference",
  "set_supplies_estimate",
  "add_supply",
  "remove_supply",
  "agree_supply_in_person",
  "approve_supplies",
  "question_supply",
  "visit_supplies",
  "supply_guide",
  "save_supply_guide",
  "supplies_board",
  "withdraw_offer",
  "offers_for",
  "choose_offer",
  "repost_request",
  "hand_to_care_team",
  "cancel_visit",
  "my_pause",
  "lift_pause",
  "reliability_board",
  "save_request_policy",
  "record_payout",
  "save_payout_account",
  "my_payout_account",
  "payout_account_for",
  "set_commission",
  "submit_review",
  "moderate_review",
  "create_support",
  "reply_support",
  "create_report",
  "review_report",
  "set_ai_summary",
  "share_report",
  "revoke_share",
  "read_shared_report",
  "set_account_role",
  "share_report_with_doctor",
  "revoke_doctor_share",
  "doctor_reports",
  "doctor_report",
  "owner_summary",
  "save_push_subscription",
  "remove_push_subscription",
  "discover_providers",
  "eligible_providers",
  // Optional professional photos (migration 042).
  "save_profile_photo",
  "remove_profile_photo",
  "profile_photo",
  "has_profile_photo",
  "brand",
  "brand_logo",
  "save_brand",
  "save_features",
  "set_brand_logo",
  "clear_brand_logo",
  "provider_profile",
  "provider_reviews",
  "provider_open_times",
  // Phone sign-in and required mobile numbers (migrations 059, 061).
  "my_phone_status",
  "providers_phone_verified",
  "mobile_needed",
  "admin_account_phones",
  "admin_free_mobile",
  "set_visit_contact",
  "visit_phones",
]);
function identifier(value: string) {
  if (!/^[a-z][a-z0-9_]*$/.test(value))
    throw new Error("Invalid query identifier.");
  return '"' + value + '"';
}
function errorResult<T>(error: unknown): Result<T> {
  return {
    data: null,
    error: {
      message:
        error instanceof Error ? error.message : "Database request failed.",
    },
    count: null,
  };
}

class ReadQuery implements PromiseLike<Result<QueryResultRow[]>> {
  private columns = "*";
  private filters: string[] = [];
  private values: unknown[] = [];
  private ordering: string[] = [];
  private maximum = 1000;
  private countOnly = false;
  private countRequested = false;
  private execute: QueryExecutor;
  private table: string;
  constructor(execute: QueryExecutor, table: string) {
    this.execute = execute;
    this.table = table;
  }
  select(columns = "*", options?: { count?: "exact"; head?: boolean }) {
    this.columns =
      columns === "*"
        ? "*"
        : columns
            .split(",")
            .map((c) => identifier(c.trim()))
            .join(",");
    this.countOnly = options?.head === true;
    this.countRequested = options?.count === "exact";
    return this;
  }
  private filter(
    column: string,
    operator: "=" | "<>" | ">=" | "<=",
    value: unknown,
  ) {
    this.values.push(value);
    this.filters.push(
      `${identifier(column)} ${operator} $${this.values.length}`,
    );
    return this;
  }
  eq(column: string, value: unknown) {
    return this.filter(column, "=", value);
  }
  neq(column: string, value: unknown) {
    return this.filter(column, "<>", value);
  }
  gte(column: string, value: unknown) {
    return this.filter(column, ">=", value);
  }
  lte(column: string, value: unknown) {
    return this.filter(column, "<=", value);
  }
  is(column: string, value: null) {
    if (value !== null) throw new Error("Only null checks are supported.");
    this.filters.push(`${identifier(column)} IS NULL`);
    return this;
  }
  order(column: string, options?: { ascending?: boolean }) {
    this.ordering.push(
      identifier(column) + (options?.ascending === false ? " DESC" : " ASC"),
    );
    return this;
  }
  limit(value: number) {
    if (!Number.isInteger(value) || value < 1 || value > 1000)
      throw new Error("Invalid query limit.");
    this.maximum = value;
    return this;
  }
  private async run(): Promise<Result<QueryResultRow[]>> {
    try {
      const base =
        ` FROM public.${identifier(this.table)}` +
        (this.filters.length ? " WHERE " + this.filters.join(" AND ") : "");
      if (this.countOnly) {
        const result = await this.execute(
          "SELECT count(*)::integer AS count" + base,
          this.values,
        );
        return { data: null, count: result.rows[0].count, error: null };
      }
      const result = await this.execute(
        "SELECT " +
          this.columns +
          (this.countRequested ? ", count(*) over()::integer AS __total" : "") +
          base +
          (this.ordering.length ? " ORDER BY " + this.ordering.join(",") : "") +
          ` LIMIT ${this.maximum}`,
        this.values,
      );
      // JSON serialization normalizes pg Date values to the established UI contract.
      const rows: QueryResultRow[] = JSON.parse(JSON.stringify(result.rows));
      const count = this.countRequested ? (rows[0]?.__total ?? 0) : null;
      rows.forEach((row) => delete row.__total);
      return { data: rows, error: null, count };
    } catch (error) {
      return errorResult(error);
    }
  }
  async single(): Promise<Result<QueryResultRow>> {
    const result = await this.limit(2).run();
    if (result.error) return { ...result, data: null };
    if (result.data?.length !== 1)
      return errorResult(new Error("Expected one accessible record."));
    return { ...result, data: result.data[0] };
  }
  async maybeSingle(): Promise<Result<QueryResultRow>> {
    const result = await this.limit(2).run();
    if (result.error || !result.data?.length) return { ...result, data: null };
    if (result.data.length !== 1)
      return errorResult(new Error("Expected at most one accessible record."));
    return { ...result, data: result.data[0] };
  }
  then<TResult1 = Result<QueryResultRow[]>, TResult2 = never>(
    onfulfilled?:
      | ((value: Result<QueryResultRow[]>) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return this.run().then(onfulfilled, onrejected);
  }
}

// Functions that return rows; everything else returns a single value.
const setReturningFunctions = new Set([
  "my_phone_status",
  "providers_phone_verified",
  "admin_account_phones",
  "visit_phones",
  "pay_details",
  "visit_supplies",
  "supply_guide",
  "supplies_board",
  "owner_accounts",
  "commission_dues",
  "commission_standing",
  "commission_payments",
  "commission_board",
  "unconfirmed_payments",
  "admin_erasure_requests",
  "doctor_reports",
  "eligible_providers",
  "discover_providers",
  "provider_requests",
  "course_overview",
  "course_candidates",
  "chat_messages_for",
  "chat_threads",
  "reported_chat",
  "visit_checks_for",
  "trip_for",
  "commission_schedule",
  "my_family",
  "family_i_follow",
  "family_visits",
  "family_notes",
  "emergency_contacts_for",
  "my_emergency_contacts",
  "provider_profile",
  "provider_reviews",
  "provider_open_times",
  "admin_search",
  "my_wellbeing",
  "patient_wellbeing_for",
  "open_requests_for_me",
  "offers_for",
  "reliability_board",
  "verification_checklist",
  "my_registration",
  "registration_for",
  "payout_balances",
  "my_payout_account",
  "payout_account_for",
]);

export function createDataClient(execute: QueryExecutor) {
  return {
    from(table: string) {
      if (!tables.has(table))
        throw new Error("Table is not exposed to application queries.");
      return new ReadQuery(execute, table);
    },
    async rpc(
      name: string,
      args: Record<string, unknown> = {},
    ): Promise<Result<QueryResultRow[] | string | null>> {
      if (!functions.has(name))
        return errorResult(
          new Error("Function is not exposed to application queries."),
        );
      try {
        const entries = Object.entries(args);
        const call = `public.${identifier(name)}(${entries.map(([key], i) => `${identifier(key)} => $${i + 1}`).join(",")})`;
        const setReturning = setReturningFunctions.has(name);
        const result = await execute(
          setReturning
            ? "SELECT * FROM " + call
            : "SELECT " + call + " AS result",
          entries.map(([, value]) => value),
        );
        return {
          data: JSON.parse(
            JSON.stringify(
              setReturning ? result.rows : (result.rows[0]?.result ?? null),
            ),
          ),
          error: null,
          count: null,
        };
      } catch (error) {
        return errorResult(error);
      }
    },
  };
}
