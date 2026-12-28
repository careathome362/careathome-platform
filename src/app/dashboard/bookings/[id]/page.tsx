import { shownPhone } from "@/lib/phone";
import { bookingStatusGuidance } from "@/modules/bookings/validation";
import { CheckoutPanel } from "@/modules/payments/panel";
import { VisitPayment } from "@/modules/payments/visit-payment";
import { SuppliesPanel, loadSupplies } from "@/modules/supplies/panel";
import { currentPayment } from "@/modules/payments/current";
import { VisitProgress } from "@/components/visit-progress";
import { TripMap } from "@/components/trip-map";
import { featureOn } from "@/lib/brand";
import { OnTheWay } from "@/components/on-the-way";
import { mapTiles } from "@/modules/tracking/tiles";
import type { Trip } from "@/modules/tracking/actions";
import type { MessageKey } from "@/i18n/messages/en";
import { whenText } from "@/modules/home/parts";
import { directionsUrl } from "@/modules/home/when";
import { MessageCircle, Navigation, UserRound } from "lucide-react";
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
import { initials, localInput } from "@/lib/format";
import { getI18n } from "@/i18n/server";
import { toCheckins } from "@/modules/progress/wellbeing";
import { preferenceText, professionalText } from "@/i18n/labels";
import { money } from "@/lib/utils";
import {
  CancelVisitSheet,
  CounterOfferPanel,
  OpenRequestPanel,
} from "@/modules/requests/panels";
import {
  loadOpenRequests,
  privateOffer,
} from "@/modules/requests/professional";
import { OpenRequestCard } from "@/components/open-request-card";
import { privateRequestOpen, requestPhase } from "@/modules/requests/status";
import { requestTime } from "@/modules/home/when";
import {
  assignmentNote,
  dayIn,
  rankProfessionals,
} from "@/modules/bookings/suggest";

import type {
  Booking,
  ChatMessage,
  ChatThread,
  EmergencyContact,
  RecordEntry,
  VisitCheck,
  Provider,
  ProviderRequest,
  OfferRow,
} from "@/modules/care/types";
export default async function Visit({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ message?: string; error?: string; booked?: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const q = await searchParams;
  const { client, profile } = await requireAccount();
  // Doctors and platform owners have no visit access (SRS 2.3).
  if (profile.role === "doctor" || profile.role === "owner") notFound();
  const { t, rich, text, dateTime, shortDate } = await getI18n();
  const { data, error } = await client
    .from("bookings")
    .select("*")
    .eq("id", id)
    .single();
  if (error || !data) {
    // A professional reads an open request only through the safe request view.
    if (profile.role !== "provider") notFound();
    const [{ data: open }, { data: zone }, openRequests] = await Promise.all([
      client.rpc("provider_requests", { p_booking: id }),
      client.from("settings").select("timezone,currency").single(),
      loadOpenRequests(client),
    ]);
    const request = (Array.isArray(open) ? open : [])[0] as
      ProviderRequest | undefined;
    // An open request (migration 032) the professional may offer on: the same safe view, no address.
    const openRow = openRequests.rows.find(
      (r) => r.booking_id === id && !r.private_request,
    );
    // Course visits are decided as a whole on the course page.
    if (request?.course_id) redirect("/dashboard/courses/" + request.course_id);
    return (
      <>
        <Link href="/dashboard/bookings" className="text-link mb-5">
          {t("visit.allVisits")}
        </Link>
        {q.error && (
          <p className="notice error" role="alert">
            {text(q.error)}
          </p>
        )}
        {request ? (
          <>
            <PageHeading
              eyebrow={t("visit.requestCode", {
                code: id.slice(0, 8).toUpperCase(),
              })}
              title={t("visit.requestForYou")}
              description={t("dash.requestsText")}
            />
            <ProviderRequestCard
              request={request}
              timezone={zone?.timezone ?? "Asia/Karachi"}
              back={"/dashboard/bookings/" + id}
              offer={privateOffer(openRequests.rows, id)}
            />
          </>
        ) : openRow && !openRequests.pausedUntil ? (
          <>
            <PageHeading
              eyebrow={t("visit.requestCode", {
                code: id.slice(0, 8).toUpperCase(),
              })}
              title={t("openreq.title")}
              description={t("openreq.intro")}
            />
            <OpenRequestCard
              row={openRow}
              timezone={zone?.timezone ?? "Asia/Karachi"}
              currency={zone?.currency ?? "PKR"}
              back={"/dashboard/bookings/" + id}
              minutesLeft={Math.max(
                0,
                Math.ceil(
                  (Date.parse(openRow.open_until) - requestTime()) / 60000,
                ),
              )}
            />
          </>
        ) : (
          <>
            <PageHeading
              eyebrow={t("visit.visitCode", {
                code: id.slice(0, 8).toUpperCase(),
              })}
              title={t("visit.closedTitle")}
              description={t("visit.closedText")}
            />
            <Link className="primary-link" href="/dashboard/bookings">
              {t("visit.backToVisits")}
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
      // Every payment of the visit: after a professional cancelled, a refunded one can sit before the current one.
      client
        .from("payments")
        .select("*")
        .eq("booking_id", id)
        .order("created_at"),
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
    featureOn("chat") &&
    !b.course_id &&
    !!b.accepted_at &&
    (profile.role === "patient" || profile.role === "provider");
  const [chatRows, chatList] = chatOpen
    ? await Promise.all([
        client.rpc("chat_messages_for", { p_thread: id }),
        client.rpc("chat_threads", {}),
      ])
    : [{ data: [] }, { data: [] }];
  // The patient's shared "how do you feel" check-ins, for this visit's professional only (migration 044).
  const wellbeing =
    profile.role === "provider" && b.accepted_at
      ? toCheckins(
          (await client.rpc("patient_wellbeing_for", { p_booking: id })).data,
        )
      : [];
  const chatThread = (
    (Array.isArray(chatList.data) ? chatList.data : []) as ChatThread[]
  ).find((t) => t.thread_id === id);
  const nameOf = (providerId: string) =>
    (names.data as { id: string; public_name: string }[] | null)?.find(
      (x) => x.id === providerId,
    )?.public_name ?? t("who:A professional");
  const tz = c.data?.timezone ?? "Asia/Karachi";
  const admin = profile.role === "admin",
    patient = profile.role === "patient",
    provider = profile.role === "provider";
  const terminal = ["Completed", "Cancelled"].includes(b.status),
    back = "/dashboard/bookings/" + id;
  // FR-048: rank the eligible professionals for the administrator's offer; they may still choose anyone listed.
  const offering =
    admin &&
    !b.course_id &&
    (["Pending Assignment", "Reassignment Required"].includes(b.status) ||
      overdue) &&
    candidates.length > 0;
  const suggestions = offering
    ? await (async () => {
        const ids = new Set(candidates.map((x) => x.id));
        const day = dayIn(b.starts_at, tz);
        const from = new Date(
          Date.parse(b.starts_at) - 36 * 3600000,
        ).toISOString();
        const to = new Date(
          Date.parse(b.starts_at) + 36 * 3600000,
        ).toISOString();
        const [past, busy] = await Promise.all([
          client
            .from("bookings")
            .select("provider_id")
            .eq("patient_id", b.patient_id)
            .eq("status", "Completed"),
          client
            .from("bookings")
            .select("provider_id,starts_at,status")
            .gte("starts_at", from)
            .lte("starts_at", to),
        ]);
        const visitsThatDay = new Map<string, number>();
        for (const v of (busy.data ?? []) as {
          provider_id: string | null;
          starts_at: string;
          status: string;
        }[])
          if (
            v.provider_id &&
            ids.has(v.provider_id) &&
            ["Confirmed", "In Progress"].includes(v.status) &&
            dayIn(v.starts_at, tz) === day
          )
            visitsThatDay.set(
              v.provider_id,
              (visitsThatDay.get(v.provider_id) ?? 0) + 1,
            );
        return rankProfessionals(candidates, {
          preferredProviderId: b.preferred_provider_id,
          previousCarers: new Set(
            ((past.data ?? []) as { provider_id: string | null }[]).flatMap(
              (x) => (x.provider_id ? [x.provider_id] : []),
            ),
          ),
          visitsThatDay,
        });
      })()
    : [];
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
  const checks = (
    Array.isArray(checkRows.data) ? checkRows.data : []
  ) as VisitCheck[];
  const sosReports = (Array.isArray(sosRows.data) ? sosRows.data : []) as {
    id: string;
  }[];
  const contactRows =
    admin && sosReports.length
      ? (await client.rpc("emergency_contacts_for", { p_booking: id })).data
      : [];
  const contacts = (
    Array.isArray(contactRows) ? contactRows : []
  ) as EmergencyContact[];
  const showSos = (patient || accepted) && sosWindowOpen(b);
  // Phone numbers for a direct call (migration 061): the professional and the patient see each
  // other's from acceptance until a day after the visit; administrators always.
  const phoneRows =
    admin || patient || accepted
      ? (await client.rpc("visit_phones", { p_booking: id })).data
      : null;
  const phones = (Array.isArray(phoneRows) ? phoneRows[0] : null) as {
    patient_phone: string | null;
    provider_phone: string | null;
  } | null;
  const callPatient = (admin || accepted) && phones?.patient_phone;
  const callPro = (admin || patient) && phones?.provider_phone;
  // The professional sees their patient's name, which the visit's (or course's) chat carries.
  const patientThreads = accepted
    ? chatOpen
      ? chatList.data
      : (await client.rpc("chat_threads", {})).data
    : [];
  const patientName =
    (
      (Array.isArray(patientThreads) ? patientThreads : []) as ChatThread[]
    ).find((x) => x.thread_id === b.id || x.thread_id === b.course_id)
      ?.counterpart ?? t("today.yourPatient");
  // Open requests (migration 032): time left and the offers so far, for the patient and administrators.
  const phase = requestPhase(
    {
      status: b.status,
      provider_id: b.provider_id,
      open_until: b.open_until ?? null,
    },
    requestTime(),
  );
  // A private request whose professional may still answer can carry their own price (a counter-offer).
  const counterOpen = !phase && privateRequestOpen(b, requestTime());
  const offerRows =
    (phase === "offers" || counterOpen) && (patient || admin)
      ? (await client.rpc("offers_for", { p_booking: id })).data
      : [];
  const offers = (Array.isArray(offerRows) ? offerRows : []) as OfferRow[];
  const payment = currentPayment(
    (Array.isArray(pay.data) ? pay.data : []) as ({
      status: string;
      created_at: string;
      refunded_at: string | null;
    } & Record<string, unknown>)[],
    b.accepted_at,
  );
  // Live tracking (B4): from 3 hours before a confirmed visit until it starts.
  const tripOpen =
    b.status === "Confirmed" &&
    !!b.accepted_at &&
    Date.parse(b.starts_at) - 3 * 3600000 <= requestTime() &&
    requestTime() <= Date.parse(b.starts_at) + 2 * 3600000;
  const tripRow =
    tripOpen && (patient || admin || accepted)
      ? (await client.rpc("trip_for", { p_booking: id })).data
      : null;
  const tripData = (Array.isArray(tripRow) ? tripRow[0] : null) as Record<
    string,
    unknown
  > | null;
  const when = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
  const trip: Trip | null = tripData
    ? {
        active: tripData.active === true,
        startedAt: when(tripData.started_at),
        lat: (tripData.lat as number | null) ?? null,
        lng: (tripData.lng as number | null) ?? null,
        accuracy: (tripData.accuracy_m as number | null) ?? null,
        locatedAt: when(tripData.located_at),
        homeLat: (tripData.home_lat as number | null) ?? null,
        homeLng: (tripData.home_lng as number | null) ?? null,
      }
    : null;
  // One clear next step per visit, pinned to the bottom of the screen on phones.
  const payable =
    patient &&
    ["Confirmed", "In Progress", "Completed"].includes(b.status) &&
    !["Paid", "Refunded"].includes(payment?.status ?? "");
  // The one bill includes supplies used once the visit has started (migration 056).
  const suppliesDue =
    payable && ["In Progress", "Completed"].includes(b.status)
      ? (await loadSupplies(client, id)).total
      : 0;
  const canMessage = !!chatThread && !chatThread.read_only;
  const next: {
    label: string;
    button: string;
    href: string;
    amount?: string;
  } | null =
    provider &&
    accepted &&
    b.status === "Confirmed" &&
    trip &&
    !trip.active &&
    Date.parse(b.starts_at) - 30 * 60000 > requestTime()
      ? { label: t("trip.title"), button: t("trip.setOff"), href: "#trip" }
      : provider && accepted && b.status === "Confirmed"
        ? {
            label: t("visit.nextStart"),
            button: t("visit.nextStartBtn"),
            href: "#start",
          }
        : provider && accepted && b.status === "In Progress"
          ? {
              label: t("visit.nextFinish"),
              button: t("visit.nextFinishBtn"),
              href: "#finish",
            }
          : payable
            ? {
                label: t("visit.nextPay"),
                amount: money(b.price_minor + suppliesDue, b.currency),
                button: t("visit.nextPayBtn"),
                href: "#pay",
              }
            : patient && b.status === "Completed" && !review.data
              ? {
                  label: t("visit.nextReview"),
                  button: t("visit.nextReviewBtn"),
                  href: "#review",
                }
              : canMessage && !admin
                ? {
                    label: t("visit.nextMessage"),
                    button: t("visit.message"),
                    href: "#chat",
                  }
                : null;
  return (
    <>
      <Link href="/dashboard/bookings" className="text-link mb-4">
        {t("visit.allVisits")}
      </Link>
      {q.error ? (
        <p className="notice error" role="alert">
          {text(q.error)}
        </p>
      ) : q.message && q.booked === "1" && profile.role === "patient" ? (
        <section className="booked-card" aria-labelledby="booked-title">
          <svg className="booked-check" viewBox="0 0 52 52" aria-hidden>
            <circle cx="26" cy="26" r="24" />
            <path d="M15 27l7 7 15-16" />
          </svg>
          <div>
            <h2 id="booked-title">
              {b.provider_id ? t("booked.sentTitle") : t("booked.savedTitle")}
            </h2>
            <p role="status">{text(q.message)}</p>
            <ol className="booked-steps">
              <li>
                {b.provider_id ? t("booked.step1Pro") : t("booked.step1Team")}
              </li>
              <li>{t("booked.step2")}</li>
              <li>{t("booked.step3")}</li>
            </ol>
          </div>
        </section>
      ) : q.message ? (
        <p className="notice" role="status">
          {text(q.message)}
        </p>
      ) : null}
      <PageHeading
        title={s.data?.name ?? t("visit.homeVisit")}
        description={
          (await whenText(b.starts_at, b.ends_at, tz)) + " · " + b.area
        }
        action={<Badge status={b.status} label={bookingDisplayLabel(b)} />}
      />
      {trip && accepted && featureOn("tracking") && (
        <div id="trip" className="anchor-target">
          <OnTheWay booking={id} active={trip.active} name={patientName} />
        </div>
      )}
      {trip && !provider && featureOn("tracking") && (
        <div id="trip" className="anchor-target">
          <TripMap
            booking={id}
            initial={trip}
            name={p.data?.public_name ?? t("who:Your professional")}
            tiles={mapTiles()}
          />
        </div>
      )}
      <Panel className="status-card mb-5">
        <p className="status-line">
          {phase
            ? t(phase === "offers" ? "req.guideOffers" : "req.guideNoDeal")
            : overdue
              ? t("visit.overdue")
              : provider &&
                  [
                    "Requested",
                    "Confirmed",
                    "In Progress",
                    "Completed",
                    "Cancelled",
                  ].includes(b.status)
                ? t(("guidePro:" + b.status) as MessageKey)
                : text(bookingStatusGuidance(b.status))}
        </p>
        <VisitProgress status={b.status} />
        {b.course_id && (
          <p className="muted">
            {t("visit.ofCourse", { position, count: siblings.length })}{" "}
            <Link
              className="text-link"
              href={"/dashboard/courses/" + b.course_id}
            >
              {t("visit.openCourse")}
            </Link>
          </p>
        )}
        {showSos && <SosButton booking={id} timezone={tz} />}
        <span className="ref-code">
          {t("visit.reference", { code: id.slice(0, 8).toUpperCase() })}
        </span>
      </Panel>
      {p.data && !provider && (
        <section
          className="visit-person"
          aria-label={b.accepted_at ? t("visit.yourPro") : t("visit.chosenPro")}
        >
          <Avatar
            name={p.data.public_name}
            userId={b.provider_id}
            size="large"
          />
          <div className="visit-person-main">
            <small>
              {b.accepted_at ? t("visit.yourPro") : t("visit.chosenPro")}
            </small>
            <strong>{p.data.public_name}</strong>
            <span>
              {professionalText(t, null, p.data.profession)}
              {p.data.specialisation ? " · " + p.data.specialisation : ""}
            </span>
          </div>
          <div className="visit-person-actions">
            {canMessage && (
              <a
                className="round-action"
                href="#chat"
                aria-label={t("visit.message")}
              >
                <MessageCircle size={19} aria-hidden />
                <span>{t("visit.message")}</span>
              </a>
            )}
            {b.provider_id && (
              <Link
                className="round-action"
                href={"/providers/" + b.provider_id}
                aria-label={t("visit.profile")}
              >
                <UserRound size={19} aria-hidden />
                <span>{t("visit.profile")}</span>
              </Link>
            )}
          </div>
        </section>
      )}
      {accepted && (
        <section className="visit-person" aria-label={t("visit.yourPatient")}>
          <span className="avatar">{initials(patientName)}</span>
          <div className="visit-person-main">
            <small>{t("visit.yourPatient")}</small>
            <strong>{patientName}</strong>
            <span>
              <bdi>
                {b.address}, {b.area}
              </bdi>
            </span>
          </div>
          <div className="visit-person-actions">
            {canMessage && (
              <a
                className="round-action"
                href="#chat"
                aria-label={t("visit.message")}
              >
                <MessageCircle size={19} aria-hidden />
                <span>{t("visit.message")}</span>
              </a>
            )}
            <a
              className="round-action"
              href={directionsUrl(b.address, b.area)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("today.directions")}
            >
              <Navigation size={19} aria-hidden />
              <span>{t("today.directions")}</span>
            </a>
          </div>
        </section>
      )}
      {phase && (patient || admin) && (
        <OpenRequestPanel
          booking={b}
          offers={offers}
          standard={
            b.standard_price_minor ?? s.data?.price_minor ?? b.price_minor
          }
          config={c.data}
          role={patient ? "patient" : "admin"}
          back={back}
        />
      )}
      {counterOpen && (patient || admin) && (
        <CounterOfferPanel
          booking={b}
          offers={offers}
          role={patient ? "patient" : "admin"}
          back={back}
        />
      )}
      <div className="detail-grid">
        <div className="stack">
          <Panel title={t("visit.details")}>
            <dl className="detail-list">
              <div>
                <dt>{t("visit.scheduled")}</dt>
                <dd>{dateTime(b.starts_at, tz)}</dd>
              </div>
              <div>
                <dt>{t("visit.ends")}</dt>
                <dd>{dateTime(b.ends_at, tz)}</dd>
              </div>
              <div>
                <dt>{t("wiz.address")}</dt>
                <dd>
                  {b.address}
                  <br />
                  {b.area}
                  {(accepted || admin) && (
                    <>
                      <br />
                      <a
                        className="text-link"
                        href={directionsUrl(b.address, b.area)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t("today.directions")}
                      </a>
                    </>
                  )}
                </dd>
              </div>
              {patient && (
                <div>
                  <dt>{t("visit.arrival")}</dt>
                  <dd>
                    {b.visit_lat !== null ? (
                      t("visit.pinned")
                    ) : (
                      <>
                        {rich("visit.notPinned", {
                          link: (
                            <Link
                              className="text-link"
                              href="/dashboard/profile"
                            >
                              {t("visit.saveHome")}
                            </Link>
                          ),
                        })}
                      </>
                    )}
                  </dd>
                </div>
              )}
              {preferenceText(t, b.gender_preference) && (
                <div>
                  <dt>Professional</dt>
                  <dd>{preferenceText(t, b.gender_preference)}</dd>
                </div>
              )}
              <div>
                <dt>{t("visit.price")}</dt>
                <dd>
                  {money(b.price_minor, b.currency)}
                  <small className="block">{t("visit.priceKept")}</small>
                </dd>
              </div>
              <div>
                <dt>{t("visit.payment")}</dt>
                <dd>
                  <Badge status={payment?.status ?? "Not simulated"} />
                </dd>
              </div>
            </dl>
          </Panel>
          <VisitChecks
            checks={checks}
            role={admin ? "admin" : patient ? "patient" : "provider"}
            timezone={tz}
            professional={p.data?.public_name ?? t("who:Your professional")}
            lateMinutes={lateStartMinutes(b)}
          />
          {(callPatient || callPro) && (
            <Panel title={t("visit.phonesTitle")}>
              <ul className="call-list">
                {callPatient && phones?.patient_phone && (
                  <li>
                    <a
                      className="call-button"
                      href={
                        "tel:" + phones.patient_phone.replace(/[^+0-9]/g, "")
                      }
                    >
                      {t("visit.callPatient")} ·{" "}
                      {shownPhone(phones.patient_phone)}
                    </a>
                  </li>
                )}
                {callPro && phones?.provider_phone && (
                  <li>
                    <a
                      className="call-button"
                      href={
                        "tel:" + phones.provider_phone.replace(/[^+0-9]/g, "")
                      }
                    >
                      {t("visit.callPro")} · {shownPhone(phones.provider_phone)}
                    </a>
                  </li>
                )}
              </ul>
              {!admin && (
                <small className="muted">{t("visit.phonesHint")}</small>
              )}
            </Panel>
          )}
          {admin && contacts.length > 0 && (
            <Panel title="Emergency contacts (SOS on this visit)">
              <ul className="call-list">
                {contacts.map((c) => (
                  <li key={c.slot}>
                    <a
                      className="call-button"
                      href={"tel:" + c.phone.replace(/[^+0-9]/g, "")}
                    >
                      {c.name}
                      {c.relationship ? ` (${c.relationship})` : ""} · {c.phone}
                    </a>
                  </li>
                ))}
              </ul>
              <small className="muted">
                Viewing these is recorded in the audit log.
              </small>
            </Panel>
          )}
          {provider && accepted && wellbeing.length > 0 && (
            <Panel
              title={t("feel.patientTitle")}
              description={t("feel.patientText")}
            >
              <ul className="shared-feelings">
                {wellbeing.slice(0, 7).map((w) => (
                  <li key={w.day}>
                    <span className={"feeling-pill tone-" + w.score}>
                      {t(`feel.${w.score}` as "feel.1")}
                    </span>
                    <small>{shortDate(w.day + "T12:00:00Z", "UTC")}</small>
                    {w.note && <p>{w.note}</p>}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {chatThread && (
            <Panel
              id="chat"
              title={
                profile.role === "patient"
                  ? t("visit.chatWith", {
                      name: p.data?.public_name ?? t("who:your professional"),
                    })
                  : t("visit.chatPatient")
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
            <Panel title={t("visit.record")}>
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
                {t("visit.openTimeline")}
              </Link>
            </Panel>
          )}
          <Panel title={t("visit.journey")}>
            {h.data?.map((x) => (
              <div className="activity-item" key={x.id}>
                <i />
                <div>
                  <Badge
                    status={x.new_status}
                    label={bookingStatusLabel(x.new_status, !!x.new_provider)}
                  />
                  <p>{text(x.reason)}</p>
                  {x.old_start && (
                    <p>
                      {t("visit.rescheduled", {
                        from: dateTime(x.old_start, tz),
                        to: dateTime(x.new_start, tz),
                      })}
                    </p>
                  )}
                  <small>
                    {dateTime(x.created_at, tz)} ·{" "}
                    {x.actor === profile.id
                      ? t("visit.you")
                      : t("visit.careTeam")}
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
                title={t("visit.waitingFor", {
                  name: p.data?.public_name ?? t("who:your professional"),
                })}
              >
                <p className="muted text-xs">
                  {t("visit.decideUntil", {
                    time: b.respond_by
                      ? dateTime(b.respond_by, tz)
                      : t("visit.shortly"),
                  })}
                </p>
              </Panel>
            )}
          {patient && choosing && !b.course_id && (
            <Panel title={t("visit.chooseOther")}>
              {candidates.length ? (
                <ActionForm
                  op="choose"
                  fields={{ p_booking: id }}
                  back={back}
                  label={t("visit.sendRequest")}
                >
                  <label>
                    {t("visit.available")}
                    <select name="p_provider" required>
                      {candidates.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.public_name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <small>{t("visit.mustAccept")}</small>
                </ActionForm>
              ) : (
                <p className="notice">{t("visit.noneFree")}</p>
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
                {suggestions.length > 0 && (
                  <div className="mb-5" data-testid="suggested-professionals">
                    <p className="text-xs font-semibold">
                      Suggested professionals
                    </p>
                    <ol className="row-list">
                      {suggestions.slice(0, 3).map((s, i) => (
                        <li key={s.id}>
                          <div className="row-main">
                            <strong>
                              {i === 0 ? "Top suggestion: " : ""}
                              {s.name} · {s.score}/100
                            </strong>
                            <span>
                              {s.reasons.map((r) => r.detail).join(" · ")}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ol>
                    <small className="muted">
                      A rule-based score, not AI: patient preference, earlier
                      care for this patient, rating, experience, checked
                      documents and that day&apos;s workload. Only eligible,
                      free professionals are listed. You may choose anyone; your
                      choice and the top suggestion are kept in the assignment
                      history.
                    </small>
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
                      {t("visit.available")}
                      <select
                        name="p_provider"
                        required
                        defaultValue={suggestions[0]?.id}
                      >
                        {(suggestions.length
                          ? suggestions.map((s) => ({
                              id: s.id,
                              public_name: s.name,
                              score: s.score as number | null,
                            }))
                          : candidates.map((p) => ({
                              id: p.id,
                              public_name: p.public_name,
                              score: null as number | null,
                            }))
                        ).map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.public_name}
                            {p.score !== null ? ` · ${p.score}/100` : ""}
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
                        defaultValue={assignmentNote(suggestions[0])}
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
            <Panel id="start" title={t("visit.ready")}>
              <p className="muted text-xs mb-4">{t("visit.startWindow")}</p>
              <LocatedActionForm
                op="start"
                fields={{ p_booking: id }}
                back={back}
                label={t("visit.start")}
                note={t("visit.startNote")}
              />
            </Panel>
          )}
          {provider && b.status === "In Progress" && (
            <Panel id="finish" title={t("visit.completeTitle")}>
              <LocatedActionForm
                op="complete"
                fields={{ p_booking: id }}
                back={back}
                label={t("visit.complete")}
                note={t("visit.finishNote")}
              >
                <label>
                  {t("visit.observations")}
                  <textarea
                    name="p_observations"
                    rows={4}
                    minLength={3}
                    maxLength={10000}
                    required
                  />
                </label>
                <label>
                  {t("visit.patientReport")}
                  <textarea name="p_patient_report" maxLength={10000} />
                </label>
                <label>
                  {t("visit.notes")}
                  <textarea name="p_notes" maxLength={10000} />
                </label>
                <label>
                  {t("visit.mobility")}
                  <input name="p_mobility" type="number" min={0} max={1440} />
                </label>
                <small>{t("visit.recordNote")}</small>
              </LocatedActionForm>
            </Panel>
          )}
          {patient && (
            <div id="pay" className="anchor-target">
              <CheckoutPanel
                client={client}
                booking={id}
                payable={
                  ["Confirmed", "In Progress", "Completed"].includes(
                    b.status,
                  ) && !["Paid", "Refunded"].includes(payment?.status ?? "")
                }
              />
            </div>
          )}
          <SuppliesPanel
            visit={b}
            role={profile.role}
            back={back}
            client={client}
            paid={
              ["Paid", "Refunded"].includes(payment?.status ?? "") ||
              Boolean(
                payment?.status === "Pending" &&
                (payment as { patient_paid_at?: string | null })
                  .patient_paid_at,
              )
            }
          />
          <VisitPayment
            visit={b}
            payment={payment as Parameters<typeof VisitPayment>[0]["payment"]}
            role={profile.role}
            back={back}
            client={client}
          />
          {patient &&
            b.status === "Completed" &&
            !review.data &&
            featureOn("reviews") && (
              <Panel id="review" title={t("visit.reviewTitle")}>
                <ActionForm
                  op="review"
                  fields={{ p_booking: id }}
                  back={back}
                  label={t("visit.reviewSend")}
                >
                  <label>
                    {t("visit.rating")}
                    <select name="p_rating">
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>
                          {n} / 5
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("visit.experience")}
                    <textarea name="p_comment" maxLength={2000} />
                  </label>
                  <small>{t("visit.reviewNote")}</small>
                </ActionForm>
              </Panel>
            )}
          {!terminal && b.status !== "In Progress" && (patient || admin) && (
            <Panel title={t("visit.plans")}>
              {/* An open request is changed by re-posting or cancelling it, not by moving the time. */}
              {!phase && (
                <details>
                  <summary>{t("visit.reschedule")}</summary>
                  <ActionForm
                    op="reschedule"
                    fields={{ p_booking: id }}
                    back={back}
                    label={t("visit.saveTime")}
                  >
                    <label>
                      {t("visit.newTime", { timezone: tz })}
                      <input
                        name="p_start"
                        type="datetime-local"
                        defaultValue={localInput(b.starts_at, tz)}
                        required
                      />
                    </label>
                    <label>
                      {t("common.reason")}
                      <input
                        name="p_reason"
                        minLength={3}
                        maxLength={500}
                        required
                      />
                    </label>
                    <small>
                      {t("visit.rescheduleNote", {
                        hours: c.data?.cancellation_cutoff_hours,
                      })}
                    </small>
                  </ActionForm>
                </details>
              )}
              {patient && !b.course_id ? (
                <CancelVisitSheet
                  booking={b}
                  role="patient"
                  config={c.data}
                  back={back}
                  summary={phase ? t("cancel.request") : t("visit.cancel")}
                />
              ) : (
                <details className="mt-5">
                  <summary>{t("visit.cancel")}</summary>
                  <ActionForm
                    op="cancel"
                    fields={{ p_booking: id }}
                    back={back}
                    label={t("visit.confirmCancel")}
                    variant="outline"
                  >
                    <label>
                      {t("visit.cancelReason")}
                      <textarea
                        name="p_reason"
                        minLength={3}
                        maxLength={500}
                        required
                      />
                    </label>
                    <small>
                      {t("visit.cancelNote", {
                        hours: c.data?.cancellation_cutoff_hours,
                      })}
                    </small>
                  </ActionForm>
                </details>
              )}
            </Panel>
          )}
          {(provider || admin) && b.status === "Confirmed" && (
            <Panel title={t("visit.availabilityChange")}>
              {provider && accepted && !b.course_id ? (
                <CancelVisitSheet
                  booking={b}
                  role="provider"
                  config={c.data}
                  back={back}
                  summary={t("cancel.proSummary")}
                />
              ) : (
                <details>
                  <summary>{t("visit.requestReassign")}</summary>
                  <ActionForm
                    op="reassign"
                    fields={{ p_booking: id }}
                    back={back}
                    label={t("visit.moveReassign")}
                  >
                    <label>
                      {t("common.reason")}
                      <textarea
                        name="p_reason"
                        minLength={3}
                        maxLength={500}
                        required
                      />
                    </label>
                    <small>{t("visit.reassignNote")}</small>
                  </ActionForm>
                </details>
              )}
            </Panel>
          )}
          {(patient || (provider && b.accepted_at)) && (
            <Panel title={t("visit.notRight")}>
              <div className="stack">
                <ReportConcern booking={id} back={back} />
                {chatThread && (
                  <ReportConcern
                    thread={id}
                    back={back}
                    label={t("visit.reportChat")}
                  />
                )}
              </div>
            </Panel>
          )}
          <Panel title={t("visit.help")}>
            <p className="muted text-xs mb-4">{t("visit.helpText")}</p>
            <Link
              className="text-link"
              href={"/dashboard/support?booking=" + id}
            >
              {t("visit.contact")}
            </Link>
            {patient && terminal && (
              <Link
                className="text-link mt-5"
                href={"/dashboard/new?service=" + b.service_id}
              >
                {t("visit.another")}
              </Link>
            )}
          </Panel>
        </div>
      </div>
      {next && (
        <aside className="next-step" aria-label={t("visit.nextBar")}>
          <div>
            <small>{next.label}</small>
            {next.amount && <strong>{next.amount}</strong>}
          </div>
          <a className="primary-link" href={next.href}>
            {next.button}
          </a>
        </aside>
      )}
    </>
  );
}
