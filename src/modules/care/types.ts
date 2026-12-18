export type Profile = {
  id: string;
  name: string;
  role: "patient" | "provider" | "admin" | "doctor" | "owner";
  active: boolean;
};
export type Service = {
  id: string;
  name: string;
  category: "nurse" | "physiotherapist";
  description: string;
  duration_minutes: number;
  price_minor: number;
  currency: string;
  active: boolean;
};
export type Booking = {
  id: string;
  patient_id: string;
  provider_id: string | null;
  preferred_provider_id: string | null;
  service_id: string;
  starts_at: string;
  ends_at: string;
  address: string;
  area: string;
  status: string;
  price_minor: number;
  currency: string;
  created_at: string;
  respond_by: string | null;
  accepted_at: string | null;
  course_id: string | null;
  gender_preference: "Female" | "Male" | null;
  visit_lat: number | null;
  visit_lng: number | null;
  // Open requests (migration 032): the window, the price the patient posted and the standard price.
  open_until?: string | null;
  patient_price_minor?: number | null;
  standard_price_minor?: number | null;
  late_cancellation?: boolean;
};
/** A live offer on the patient's open request (offers_for). */
export type OfferRow = {
  offer_id: string;
  provider_id: string;
  public_name: string | null;
  gender: "Female" | "Male" | null;
  experience_years: number | null;
  rating: number | null;
  completed: number;
  cancellation_rate: number;
  price_minor: number;
  note: string | null;
  accepted_patient_price: boolean;
  created_at: string;
  supplies_minor?: number | null;
};
/** An open or private request a professional may offer on (open_requests_for_me); no address. */
export type OpenRequestRow = {
  booking_id: string;
  service_name: string;
  area: string;
  starts_at: string;
  duration_minutes: number;
  patient_first_name: string;
  patient_price_minor: number;
  standard_price_minor: number;
  band_min_minor: number;
  band_max_minor: number;
  urgent: boolean;
  open_until: string;
  gender_preference: "Female" | "Male" | null;
  private_request: boolean;
  my_offer_minor: number | null;
  my_offer_note: string | null;
  own_supplies?: boolean;
  supplies_note?: string | null;
  my_supplies_minor?: number | null;
};
/** An open request as the chosen professional sees it before accepting (no street address). */
export type ProviderRequest = {
  id: string;
  service_name: string;
  duration_minutes: number;
  price_minor: number;
  currency: string;
  starts_at: string;
  ends_at: string;
  area: string;
  patient_label: string;
  respond_by: string;
  course_id: string | null;
  own_supplies?: boolean;
  supplies_note?: string | null;
};
/** A concern report as the reporter or an administrator sees it. */
export type ConcernReport = {
  id: string;
  reporter: string;
  category: string;
  description: string;
  booking_id: string | null;
  course_id: string | null;
  thread_id: string | null;
  status: "Open" | "In review" | "Resolved" | "Dismissed";
  outcome: string | null;
  urgent: boolean;
  sos: boolean;
  lat: number | null;
  lng: number | null;
  created_at: string;
  updated_at: string;
};
/** A start or finish check; positions and flags are null for the patient. */
export type VisitCheck = {
  kind: "start" | "finish";
  checked_at: string;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  distance_m: number | null;
  flag: "far" | "no_location" | null;
};
/** One required item on a professional's verification checklist. */
export type VerificationItem = {
  kind: string;
  status:
    | "Missing"
    | "Waiting for review"
    | "Accepted"
    | "Needs a new copy"
    | "Expiring soon"
    | "Expired";
  credential_id: string | null;
  /** A `date` column: pg returns a Date; use isoDate / dateLabel to read it. */
  expires_on: Date | string | null;
  note: string | null;
  uploaded_at: string | null;
  renewal_waiting: boolean;
};
/** A stored document as the professional or an administrator reads it. */
export type CredentialDocument = {
  id: string;
  provider_id: string;
  kind: string;
  label: string;
  expires_on: Date | string | null;
  issued_on: Date | string | null;
  review_status: "Waiting" | "Accepted" | "Needs new copy";
  review_note: string | null;
  created_at: string;
};
export type EmergencyContact = {
  slot: number;
  name: string;
  relationship: string;
  phone: string;
};
/** A chat message as the signed-in person sees it. */
export type ChatMessage = {
  id: string;
  sender_name: string;
  mine: boolean;
  body: string;
  created_at: string;
};
/** One of the signed-in person's chats (a single visit or a care course). */
export type ChatThread = {
  thread_id: string;
  kind: "visit" | "course";
  title: string | null;
  counterpart: string | null;
  last_body: string | null;
  last_at: string | null;
  unread: number;
  read_only: boolean;
  counterpart_id: string | null;
  counterpart_role: "provider" | "patient" | null;
  starts_at: string | null;
};
/** One row of course_overview: a care course's derived progress (SRS FR-030, FR-032). */
export type CourseOverview = {
  id: string;
  service_name: string;
  provider_id: string | null;
  provider_name: string | null;
  planned: number;
  completed: number;
  remaining: number;
  cancelled: number;
  status: "Pending" | "Not Started" | "In Progress" | "Completed" | "Cancelled";
  needs_new_professional: number;
  next_visit: string | null;
  total_price_minor: number;
  currency: string | null;
  weekdays: number[];
  first_start: string;
};
export type Provider = {
  id: string;
  public_name: string;
  profession: string;
  qualifications: string;
  experience_years: number;
  specialisation: string;
  areas: string[];
  verification: string;
  bio: string;
  demo: boolean;
  gender: "Female" | "Male" | null;
  documents_checked?: boolean;
  rating?: number | null;
  review_count?: number;
  min_price?: number;
  services?: Service[];
};
export type RecordEntry = {
  id: string;
  booking_id: string;
  patient_id: string;
  provider_id: string;
  service_id: string;
  visit_at: string;
  observations: string;
  patient_report: string;
  notes: string;
  mobility_minutes: number | null;
  author_name: string;
  created_at: string;
  amendments?: Amendment[];
};
export type Amendment = {
  id: string;
  record_id: string;
  author_name: string;
  content: string;
  reason: string;
  created_at: string;
};
export type Report = {
  id: string;
  patient_id: string;
  creator: string;
  period_start: string;
  period_end: string;
  title: string;
  summary: string;
  source_records: RecordEntry[];
  adapter: string;
  reviewed_at: string | null;
  created_at: string;
};
export type Settings = {
  timezone: string;
  currency: string;
  travel_buffer_minutes: number;
  cancellation_cutoff_hours: number;
  enforce_credential_expiry: boolean;
  require_admin_mfa: boolean;
  decision_window_hours: number;
  decision_lead_hours: number;
};
