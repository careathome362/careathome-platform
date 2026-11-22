import { bookingStatusGuidance } from "@/modules/bookings/validation";
import { CheckoutPanel } from "@/modules/payments/panel";
import { paymentMode } from "@/modules/payments/safepay";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requireAccount } from "@/modules/accounts/session";
import {
  PageHeading,
  Panel,
  Badge,
  ActionForm,
  Avatar,
} from "@/components/care-ui";
import { RecordView } from "@/components/record-view";
import { ProviderRequestCard } from "@/components/provider-request-card";
import { ChatPanel } from "@/components/chat-panel";
import { ReportConcern } from "@/components/report-concern";
import { LocatedActionForm } from "@/components/located-action-form";
import { SosButton } from "@/components/sos-button";
import { VisitChecks } from "@/components/visit-checks";
import { lateStartMinutes, sosWindowOpen } from "@/modules/safety/sos";
import {
  bookingDisplayLabel,
  bookingStatusLabel,
  isOverdueRequest,
  startsInFuture,
} from "@/modules/bookings/status";
import { dateTime, localInput } from "@/lib/format";
import { money } from "@/lib/utils";
import { preferenceLabel } from "@/modules/bookings/gender";
import type {
  Booking,
  ChatMessage,
  ChatThread,
  EmergencyContact,
  RecordEntry,
  VisitCheck,
  Provider,
  ProviderRequest,
} from "@/modules/care/types";
export default async function Visit({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ message?: string; error?: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const q = await searchParams;
  const { client, profile } = await requireAccount();
  const { data, error } = await client
    .from("bookings")
    .select("*")
    .eq("id", id)
    .single();
  if (error || !data) {
    // A professional reads an open request only through the safe request view.
    if (profile.role !== "provider") notFound();
    const [{ data: open }, { data: zone }] = await Promise.all([
      client.rpc("provider_requests", { p_booking: id }),
      client.from("settings").select("timezone").single(),
    ]);
    const request = (Array.isArray(open) ? open : [])[0] as
      ProviderRequest | undefined;
    // Course visits are decided as a whole on the course page.
    if (request?.course_id) redirect("/dashboard/courses/" + request.course_id);
    return (
      <>
        <Link href="/dashboard/bookings" className="text-link mb-5">
          ← All visits
        </Link>
        {q.error && (
          <p className="notice error" role="alert">
            {q.error}
          </p>
        )}
        {request ? (
          <>
            <PageHeading
              eyebrow={"REQUEST " + id.slice(0, 8).toUpperCase()}
              title="A visit request for you"
              description="Accept or decline before the respond-by time."
            />
            <ProviderRequestCard
              request={request}
              timezone={zone?.timezone ?? "Asia/Karachi"}
              back={"/dashboard/bookings/" + id}
            />
          </>
        ) : (
          <>
            <PageHeading
              eyebrow={"VISIT " + id.slice(0, 8).toUpperCase()}
              title="This request is no longer open."
              description="It may have been cancelled, answered already or passed its respond-by time."
            />
            <Link className="primary-link" href="/dashboard/bookings">
              Back to your visits
            </Link>
          </>
        )}
      </>
    );
  }
  const b = data as Booking;
  const siblings = b.course_id
    ? ((
        await client
          .from("bookings")
          .select("id")
          .eq("course_id", b.course_id)
          .order("starts_at")
      ).data ?? [])
    : [];
  const position = siblings.findIndex((x) => x.id === b.id) + 1;
  const overdue = isOverdueRequest(b);
  const choosing =
    startsInFuture(b.starts_at) &&
    (["Pending Assignment", "Reassignment Required"].includes(b.status) ||
      overdue);
  const wantsCandidates =
    profile.role === "admin" || (profile.role === "patient" && choosing);
  const [s, p, h, c, r, a, pay, review, eligible, declines, names] =
    await Promise.all([
      client.from("services").select("*").eq("id", b.service_id).single(),
      b.provider_id
        ? client
            .from("provider_profiles")
            .select("*")
            .eq("id", b.provider_id)
            .single()
        : Promise.resolve({ data: null }),
      client
        .from("booking_history")
        .select("*")
        .eq("booking_id", id)
        .order("created_at"),
      client.from("settings").select("*").single(),
      client
        .from("session_records")
        .select("*")
        .eq("booking_id", id)
        .maybeSingle(),
      client.from("record_amendments").select("*").order("created_at"),
      client.from("payments").select("*").eq("booking_id", id).maybeSingle(),
      client.from("reviews").select("id").eq("booking_id", id).maybeSingle(),
      wantsCandidates
        ? client.rpc("discover_providers", {
            p_area: b.area,
            p_service: b.service_id,
            p_start: b.starts_at,
            p_gender: b.gender_preference,
          })
        : Promise.resolve({ data: [] }),
      profile.role === "provider"
        ? Promise.resolve({ data: [] })
        : client
            .from("booking_declines")
            .select("provider_id,reason,created_at")
            .eq("booking_id", id)
            .order("created_at"),
      profile.role === "admin"
        ? client.from("provider_profiles").select("id,public_name")
        : Promise.resolve({ data: [] }),
    ]);
  const declined = (declines.data ?? []) as {
    provider_id: string;
    reason: string;
    created_at: string;
  }[];
  const declinedIds = new Set(declined.map((d) => d.provider_id));
  // Offer only to professionals who are free, have not declined, and did not let this request lapse.
  const candidates = ((eligible.data ?? []) as Provider[]).filter(
    (x) => !declinedIds.has(x.id) && !(overdue && x.id === b.provider_id),
  );
  // Chat for single visits once the professional has accepted (course chats live on the course page).
  const chatOpen =
    !b.course_id &&
    !!b.accepted_at &&
    (profile.role === "patient" || profile.role === "provider");
  const [chatRows, chatList] = chatOpen
    ? await Promise.all([
        client.rpc("chat_messages_for", { p_thread: id }),
        client.rpc("chat_threads", {}),
      ])
    : [{ data: [] }, { data: [] }];
  const chatThread = (
    (Array.isArray(chatList.data) ? chatList.data : []) as ChatThread[]
  ).find((t) => t.thread_id === id);
  const nameOf = (providerId: string) =>
    (names.data as { id: string; public_name: string }[] | null)?.find(
      (x) => x.id === providerId,
    )?.public_name ?? "A professional";
  const tz = c.data?.timezone ?? "Asia/Karachi";
  const admin = profile.role === "admin",
    patient = profile.role === "patient",
    provider = profile.role === "provider";
  const terminal = ["Completed", "Cancelled"].includes(b.status),
    back = "/dashboard/bookings/" + id;
  // Visit safety: checks by role, the SOS button in its window, and contacts for administrators after an SOS.
  const accepted = provider && b.provider_id === profile.id && !!b.accepted_at;
  const [checkRows, sosRows] = await Promise.all([
    admin || patient || accepted
      ? client.rpc("visit_checks_for", { p_booking: id })
      : Promise.resolve({ data: [] }),
    admin
      ? client
          .from("concern_reports")
          .select("id")
          .eq("booking_id", id)
          .eq("sos", true)
      : Promise.resolve({ data: [] }),
  ]);
  const checks = (Array.isArray(checkRows.data) ? checkRows.data : []) as VisitCheck[];
  const sosReports = (Array.isArray(sosRows.data) ? sosRows.data : []) as { id: string }[];
  const contactRows =
    admin && sosReports.length
      ? (await client.rpc("emergency_contacts_for", { p_booking: id })).data
      : [];
  const contacts = (Array.isArray(contactRows) ? contactRows : []) as EmergencyContact[];
  const showSos = (patient || accepted) && sosWindowOpen(b);
  return (
    <>
      <Link href="/dashboard/bookings" className="text-link mb-5">
        ← All visits
      </Link>
      <PageHeading
        eyebrow={"VISIT " + id.slice(0, 8).toUpperCase()}
        title={s.data?.name ?? "Your home visit"}
        description={dateTime(b.starts_at, tz) + " · " + tz}
        action={<Badge status={b.status} label={bookingDisplayLabel(b)} />}
      />
      <p className="notice">
        {overdue
          ? "No reply yet. Your care team is finding a professional, and you can choose someone else below."
          : bookingStatusGuidance(b.status)}
      </p>
      {b.course_id && (
        <p className="notice">
          Visit {position} of {siblings.length} · Part of a care course.{" "}
          <Link
            className="text-link"
            href={"/dashboard/courses/" + b.course_id}
          >
            Open the course
          </Link>
        </p>
      )}
      {q.message && (
        <p className="notice" role="status">
          {q.message}
        </p>
      )}
      {q.error && (
        <p className="notice error" role="alert">
          {q.error}
        </p>
      )}
      {showSos && <SosButton booking={id} timezone={tz} />}
      <div className="detail-grid">
        <div className="stack">
          <Panel title="The details, all together">
            <dl className="detail-list">
              <div>
                <dt>Scheduled time</dt>
                <dd>{dateTime(b.starts_at, tz)}</dd>
              </div>
              <div>
                <dt>Visit ends</dt>
                <dd>{dateTime(b.ends_at, tz)}</dd>
              </div>
              <div>
                <dt>Visit address</dt>
                <dd>
                  {b.address}
                  <br />
                  {b.area}
                </dd>
              </div>
              {patient && (
                <div>
                  <dt>Arrival check</dt>
                  <dd>
                    {b.visit_lat !== null ? (
                      "Your address is pinned, so your care team can confirm your professional arrived."
                    ) : (
                      <>
                        Not pinned.{" "}
                        <Link className="text-link" href="/dashboard/profile">
                          Save your home location
                        </Link>{" "}
                        to help confirm arrival.
                      </>
                    )}
                  </dd>
                </div>
              )}
              {preferenceLabel(b.gender_preference) && (
                <div>
                  <dt>Professional</dt>
                  <dd>{preferenceLabel(b.gender_preference)}</dd>
                </div>
              )}
              <div>
                <dt>Agreed visit price</dt>
                <dd>
                  {money(b.price_minor, b.currency)}
                  <small className="block">
                    Preserved from your original request
                  </small>
                </dd>
              </div>
              <div>
                <dt>Payment status</dt>
                <dd>
                  <Badge status={pay.data?.status ?? "Not simulated"} />
                </dd>
              </div>
            </dl>
          </Panel>
          <VisitChecks
            checks={checks}
            role={admin ? "admin" : patient ? "patient" : "provider"}
            timezone={tz}
            professional={p.data?.public_name ?? "Your professional"}
            lateMinutes={lateStartMinutes(b)}
          />
          {admin && contacts.length > 0 && (
            <Panel title="Emergency contacts (SOS on this visit)">
              <ul className="call-list">
                {contacts.map((c) => (
                  <li key={c.slot}>
                    <a className="call-button" href={"tel:" + c.phone.replace(/[^+0-9]/g, "")}>
                      {c.name}
                      {c.relationship ? ` (${c.relationship})` : ""} · {c.phone}
                    </a>
                  </li>
                ))}
              </ul>
              <small className="muted">Viewing these is recorded in the audit log.</small>
            </Panel>
          )}
          {p.data && (
            <Panel
              title={
                b.accepted_at
                  ? "Your care professional"
                  : "Your chosen professional"
              }
            >
              <div className="provider-head">
                <Avatar name={p.data.public_name} size="large" />
                <div>
                  <h3>{p.data.public_name}</h3>
                  <p className="muted text-xs">
                    {p.data.profession} · {p.data.specialisation}
                  </p>
                  <Badge status={p.data.verification} />
                </div>
              </div>
            </Panel>
          )}
          {chatThread && (
            <Panel
              title={
                profile.role === "patient"
                  ? "Chat with " + (p.data?.public_name ?? "your professional")
                  : "Chat with your patient"
              }
            >
              <ChatPanel
                thread={id}
                readOnly={chatThread.read_only}
                initial={
                  (Array.isArray(chatRows.data)
                    ? chatRows.data
                    : []) as ChatMessage[]
                }
                timezone={tz}
              />
            </Panel>
          )}
          {r.data && (
            <Panel title="Visit record">
              <RecordView
                record={
                  {
                    ...r.data,
                    amendments: a.data?.filter(
                      (x) => x.record_id === r.data?.id,
                    ),
                  } as RecordEntry
                }
                timezone={tz}
              />
              <Link className="text-link" href="/dashboard/records">
                Open care timeline →
              </Link>
            </Panel>
          )}
          <Panel title="Your visit journey">
            {h.data?.map((x) => (
              <div className="activity-item" key={x.id}>
                <i />
                <div>
                  <Badge
                    status={x.new_status}
                    label={bookingStatusLabel(x.new_status, !!x.new_provider)}
                  />
                  <p>{x.reason}</p>
                  {x.old_start && (
                    <p>
                      Rescheduled from {dateTime(x.old_start, tz)} to{" "}
                      {dateTime(x.new_start, tz)}
                    </p>
                  )}
                  <small>
                    {dateTime(x.created_at, tz)} ·{" "}
                    {x.actor === profile.id ? "You" : "Care team"}
                  </small>
                </div>
              </div>
            ))}
          </Panel>
        </div>
        <div className="stack">
          {patient &&
            !b.course_id &&
            b.status === "Requested" &&
            b.provider_id &&
            !overdue && (
              <Panel
                title={
                  "Waiting for " + (p.data?.public_name ?? "your professional")
                }
              >
                <p className="muted text-xs">
                  They can accept or decline until{" "}
                  {b.respond_by ? dateTime(b.respond_by, tz) : "shortly"}. If
                  they can&apos;t take it, your care team will help you find
                  someone else.
                </p>
              </Panel>
            )}
          {patient && choosing && !b.course_id && (
            <Panel title="Choose another professional">
              {candidates.length ? (
                <ActionForm
                  op="choose"
                  fields={{ p_booking: id }}
                  back={back}
                  label="Send request"
                >
                  <label>
                    Available professional
                    <select name="p_provider" required>
                      {candidates.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.public_name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <small>
                    They must accept before your visit is confirmed.
                  </small>
                </ActionForm>
              ) : (
                <p className="notice">
                  No one else is free at this time. Your care team is looking,
                  or you can reschedule below.
                </p>
              )}
            </Panel>
          )}
          {admin &&
            !b.course_id &&
            b.status === "Requested" &&
            !b.provider_id && (
              <Panel title="Review this request">
                <p className="muted text-xs mb-5">
                  Check the location and requested service, then move the visit
                  to the assignment queue.
                </p>
                <ActionForm
                  op="queue"
                  fields={{ p_booking: id }}
                  back={back}
                  label="Move to assignment queue"
                />
              </Panel>
            )}
          {admin &&
            !b.course_id &&
            (["Pending Assignment", "Reassignment Required"].includes(
              b.status,
            ) ||
              overdue) && (
              <Panel title="Offer to a professional">
                {b.preferred_provider_id && (
                  <p className="notice">
                    Patient preference: {b.preferred_provider_id.slice(0, 8)}.
                    Assign only if eligible and available.
                  </p>
                )}
                {declined.length > 0 && (
                  <div className="mb-4">
                    <p className="text-xs font-semibold">Declined by</p>
                    {declined.map((d) => (
                      <p className="muted text-xs" key={d.provider_id}>
                        {nameOf(d.provider_id)}: {d.reason}
                      </p>
                    ))}
                  </div>
                )}
                {candidates.length ? (
                  <ActionForm
                    op="assign"
                    fields={{ p_booking: id }}
                    back={back}
                    label="Send offer"
                  >
                    <label>
                      Available professional
                      <select name="p_provider" required>
                        {candidates.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.public_name}
                            {p.id === b.preferred_provider_id
                              ? " · Patient preference"
                              : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Assignment note
                      <input
                        name="p_reason"
                        defaultValue="Eligibility and availability reviewed"
                        minLength={3}
                        maxLength={500}
                        required
                      />
                    </label>
                    <small>
                      The professional must accept before the visit is
                      confirmed. Credentials, services, area, availability and
                      travel buffers are rechecked when they accept.
                    </small>
                  </ActionForm>
                ) : (
                  <p className="notice">
                    No eligible professional is available for this time and
                    area. Review provider availability or reschedule the
                    request.
                  </p>
                )}
              </Panel>
            )}
          {provider && b.status === "Confirmed" && (
            <Panel title="Ready to begin?">
              <p className="muted text-xs mb-4">
                You can start within 30 minutes of the scheduled visit.
              </p>
              <LocatedActionForm
                op="start"
                fields={{ p_booking: id }}
                back={back}
                label="Start this visit"
                note="We check your location once when you start, to confirm you have arrived. The visit starts even if location is off."
              />
            </Panel>
          )}
          {provider && b.status === "In Progress" && (
            <Panel title="Complete your session record">
              <LocatedActionForm
                op="complete"
                fields={{ p_booking: id }}
                back={back}
                label="Save record and complete visit"
                note="We check your location once when you finish."
              >
                <label>
                  Your observations
                  <textarea
                    name="p_observations"
                    rows={4}
                    minLength={3}
                    maxLength={10000}
                    required
                  />
                </label>
                <label>
                  Patient-reported experience
                  <textarea name="p_patient_report" maxLength={10000} />
                </label>
                <label>
                  Session notes
                  <textarea name="p_notes" maxLength={10000} />
                </label>
                <label>
                  Mobility activity, minutes (optional)
                  <input name="p_mobility" type="number" min={0} max={1440} />
                </label>
                <small>
                  Your name and timestamp are recorded. Later changes are made
                  as amendments.
                </small>
              </LocatedActionForm>
            </Panel>
          )}
          {patient && (
            <CheckoutPanel
              client={client}
              booking={id}
              payable={["Confirmed", "In Progress", "Completed"].includes(
                b.status,
              )}
            />
          )}
          {patient &&
            paymentMode() === "simulation" &&
            ["Confirmed", "In Progress", "Completed"].includes(b.status) &&
            !pay.data?.status?.match(/Paid|Refunded/) && (
              <Panel title="Try a payment simulation">
                <ActionForm
                  op="pay"
                  fields={{ p_booking: id }}
                  back={back}
                  label="Run simulation"
                >
                  <label>
                    Simulation outcome
                    <select name="p_outcome">
                      <option value="Paid">Successful payment</option>
                      <option value="Failed">Failed payment</option>
                    </select>
                  </label>
                  <small>
                    {money(b.price_minor, b.currency)} · No real charge. No card
                    details.
                  </small>
                </ActionForm>
              </Panel>
            )}
          {patient && b.status === "Completed" && !review.data && (
            <Panel title="How did your visit feel?">
              <ActionForm
                op="review"
                fields={{ p_booking: id }}
                back={back}
                label="Share your review"
              >
                <label>
                  Rating
                  <select name="p_rating">
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} / 5
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Your experience
                  <textarea name="p_comment" maxLength={2000} />
                </label>
                <small>
                  One review per completed visit. Please leave private health
                  information out of public feedback.
                </small>
              </ActionForm>
            </Panel>
          )}
          {!terminal && b.status !== "In Progress" && (patient || admin) && (
            <Panel title="Plans can change">
              <details>
                <summary>Reschedule this visit</summary>
                <ActionForm
                  op="reschedule"
                  fields={{ p_booking: id }}
                  back={back}
                  label="Save new time"
                >
                  <label>
                    New time · {tz}
                    <input
                      name="p_start"
                      type="datetime-local"
                      defaultValue={localInput(b.starts_at, tz)}
                      required
                    />
                  </label>
                  <label>
                    Reason
                    <input
                      name="p_reason"
                      minLength={3}
                      maxLength={500}
                      required
                    />
                  </label>
                  <small>
                    Confirmed visits can only move to another eligible slot.
                    Patient changes require {c.data?.cancellation_cutoff_hours}{" "}
                    hours’ notice.
                  </small>
                </ActionForm>
              </details>
              <details className="mt-5">
                <summary>Cancel this visit</summary>
                <ActionForm
                  op="cancel"
                  fields={{ p_booking: id }}
                  back={back}
                  label="Confirm cancellation"
                  variant="outline"
                >
                  <label>
                    Cancellation reason
                    <textarea
                      name="p_reason"
                      minLength={3}
                      maxLength={500}
                      required
                    />
                  </label>
                  <small>
                    This closes the booking. Cancellation requires{" "}
                    {c.data?.cancellation_cutoff_hours} hours’ notice for
                    patients. Contact support if needed.
                  </small>
                </ActionForm>
              </details>
            </Panel>
          )}
          {(provider || admin) && b.status === "Confirmed" && (
            <Panel title="A change in professional availability">
              <details>
                <summary>Request reassignment</summary>
                <ActionForm
                  op="reassign"
                  fields={{ p_booking: id }}
                  back={back}
                  label="Move to reassignment"
                >
                  <label>
                    Reason
                    <textarea
                      name="p_reason"
                      minLength={3}
                      maxLength={500}
                      required
                    />
                  </label>
                  <small>
                    The visit will need a new administrator assignment before it
                    is confirmed again.
                  </small>
                </ActionForm>
              </details>
            </Panel>
          )}
          {(patient || (provider && b.accepted_at)) && (
            <Panel title="Something not right?">
              <div className="stack">
                <ReportConcern booking={id} back={back} />
                {chatThread && (
                  <ReportConcern
                    thread={id}
                    back={back}
                    label="Report this chat"
                  />
                )}
              </div>
            </Panel>
          )}
          <Panel title="We’re here to help">
            <p className="muted text-xs mb-4">
              A question about your visit? Keep the conversation connected to
              this booking.
            </p>
            <Link
              className="text-link"
              href={"/dashboard/support?booking=" + id}
            >
              Contact your care team →
            </Link>
            {patient && terminal && (
              <Link
                className="text-link mt-5"
                href={"/dashboard/new?service=" + b.service_id}
              >
                Request another visit →
              </Link>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
