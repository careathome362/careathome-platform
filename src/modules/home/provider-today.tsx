import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  Clock3,
  MapPin,
  Navigation,
  ShieldAlert,
} from "lucide-react";
import { Badge, PageHeading, Panel } from "@/components/care-ui";
import { ProviderRequestCard } from "@/components/provider-request-card";
import {
  loadOpenRequests,
  privateOffer,
  ProfessionalOpenRequests,
} from "@/modules/requests/professional";
import { CourseRequestCard } from "@/components/course-request-card";
import { getI18n } from "@/i18n/server";
import { initials } from "@/lib/format";
import { money } from "@/lib/utils";
import { splitRequests } from "@/modules/courses/display";
import { earningsTotals } from "@/modules/payments/methods";
import type {
  Booking,
  ChatThread,
  ProviderRequest,
} from "@/modules/care/types";
import type { SectionProps } from "@/modules/care/screens/types";
import { directionsUrl, requestTime } from "./when";
import { LatestUpdates, whenText } from "./parts";
import { PasskeyOffer } from "@/components/passkey-offer";
import { MobileNumberCard } from "./mobile-card";
import { signInMethods } from "@/modules/accounts/sign-in-methods";

/** Professional home ("Today"): requests waiting for a reply, the next patient, the week and earnings. */
export async function ProviderToday({
  account,
}: {
  account: SectionProps["account"];
}) {
  const { client, profile } = account;
  const { t, dateTime } = await getI18n();
  const [b, s, th, open, e, me, n, settings] = await Promise.all([
    client.from("bookings").select("*").order("starts_at"),
    client.from("services").select("id,name"),
    client.rpc("chat_threads", {}),
    client.rpc("provider_requests", {}),
    client.from("earnings").select("*"),
    client
      .from("provider_profiles")
      .select("verification")
      .eq("id", profile.id)
      .maybeSingle(),
    client
      .from("notifications")
      .select("id,title,created_at")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(3),
    client.from("settings").select("timezone,currency").single(),
  ]);
  const tz = settings.data?.timezone ?? "Asia/Karachi";
  const [methods, openRequests, standing] = await Promise.all([
    signInMethods(),
    loadOpenRequests(client),
    client.rpc("commission_standing", {}),
  ]);
  const due = (Array.isArray(standing.data) ? standing.data[0] : null) as {
    unpaid_count: number;
    unpaid_minor: number;
    pause_after: number;
    paused: boolean;
  } | null;
  const currency = settings.data?.currency ?? "PKR";
  const now = requestTime();
  const bookings = (b.data ?? []) as Booking[];
  const services = (s.data ?? []) as { id: string; name: string }[];
  const threads = (Array.isArray(th.data) ? th.data : []) as ChatThread[];
  const requests = (
    Array.isArray(open.data) ? open.data : []
  ) as ProviderRequest[];
  const grouped = splitRequests(requests);
  const totals = earningsTotals(
    (e.data ?? []) as Parameters<typeof earningsTotals>[0],
    now,
  );
  const serviceName = (v: Booking) =>
    services.find((x) => x.id === v.service_id)?.name ?? t("card.visit");
  // Patient names come from the visit's (or course's) chat, which opens once the visit is accepted.
  const patientName = (v: Booking) =>
    threads.find((x) => x.thread_id === v.id || x.thread_id === v.course_id)
      ?.counterpart ?? t("today.yourPatient");
  const live = bookings.filter(
    (v) =>
      ["Confirmed", "In Progress"].includes(v.status) &&
      new Date(v.ends_at).getTime() > now,
  );
  const next = live.find((v) => v.status === "In Progress") ?? live[0];
  const later = live.filter((v) => v !== next).slice(0, 5);
  // Between 3 hours and 30 minutes before the visit, the next step is setting off (live tracking).
  const lead = next ? Date.parse(next.starts_at) - now : 0;
  const setOff =
    next?.status === "Confirmed" && lead > 30 * 60000 && lead <= 3 * 3600000;
  const verified = me.data?.verification === "Verified";
  return (
    <>
      <PageHeading
        title={t("dash.hello", { name: profile.name.split(" ")[0] })}
        description={t("today.intro", { count: live.length })}
        action={
          <Link className="primary-link" href="/dashboard/schedule">
            <CalendarDays size={18} />
            {t("dash.availability")}
          </Link>
        }
      />
      {due && Number(due.unpaid_count) > 0 && (
        <Link
          className={
            "request-callout mb-5 flex items-center gap-3" +
            (due.paused ? " is-danger" : "")
          }
          href="/dashboard/commission"
        >
          <ShieldAlert size={20} aria-hidden="true" />
          <span>
            <strong>
              {due.paused
                ? "Your account is paused"
                : `Commission due: ${money(Number(due.unpaid_minor), currency)}`}
            </strong>{" "}
            {due.paused
              ? `Pay ${money(Number(due.unpaid_minor), currency)} commission to receive new requests again.`
              : `${due.unpaid_count} of ${due.pause_after} unpaid visits. Pay now to keep receiving requests.`}
          </span>
          <ArrowUpRight size={18} className="ml-auto" aria-hidden="true" />
        </Link>
      )}
      {!verified && (
        <Link
          className="request-callout mb-5 flex items-center gap-3"
          href="/dashboard/profile"
        >
          <ShieldAlert size={20} />
          <span>{t("today.verify")}</span>
          <ArrowUpRight size={16} className="ms-auto" />
        </Link>
      )}
      <MobileNumberCard account={account} />
      <PasskeyOffer
        fresh={methods.fresh}
        hasPasskey={methods.passkeys.length > 0}
      />
      <div className="home-grid">
        <div>
          {next ? (
            <section className="hero-visit" aria-labelledby="next-patient">
              <span className="when">
                <Clock3 size={17} />{" "}
                {await whenText(next.starts_at, next.ends_at, tz, now)}
              </span>
              <div className="person">
                <span className="avatar">{initials(patientName(next))}</span>
                <div>
                  <h2 id="next-patient">
                    <bdi>{patientName(next)}</bdi>
                  </h2>
                  <span>{serviceName(next)}</span>
                </div>
              </div>
              <div className="facts">
                <span>
                  <Clock3 size={16} /> {dateTime(next.starts_at, tz)}
                </span>
                <span>
                  <MapPin size={16} />{" "}
                  <bdi>
                    {next.address ? next.address + ", " : ""}
                    {next.area}
                  </bdi>
                </span>
              </div>
              <div className="hero-actions">
                <Link
                  className="primary-link"
                  href={
                    `/dashboard/bookings/${next.id}` +
                    (next.status === "In Progress"
                      ? "#finish"
                      : setOff
                        ? "#trip"
                        : "#start")
                  }
                >
                  {next.status === "In Progress"
                    ? t("today.finish")
                    : setOff
                      ? t("trip.go")
                      : t("today.open")}
                </Link>
                <a
                  className="light-link"
                  href={directionsUrl(next.address, next.area)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Navigation size={17} /> {t("today.directions")}
                </a>
              </div>
            </section>
          ) : (
            <section className="hero-visit">
              <h2>{t("dash.emptyPro")}</h2>
              <p>{t("dash.emptyProText")}</p>
            </section>
          )}
          {verified && (
            <ProfessionalOpenRequests
              rows={openRequests.rows}
              pausedUntil={openRequests.pausedUntil}
              timezone={tz}
              currency={currency}
              back="/dashboard"
              limit={3}
            />
          )}
          {requests.length > 0 && (
            <Panel
              title={t("today.requests", { count: requests.length })}
              description={t("dash.requestsText")}
            >
              <div className="request-list">
                {grouped.courses.slice(0, 2).map((group) => (
                  <CourseRequestCard
                    key={group.courseId}
                    courseId={group.courseId}
                    requests={group.requests}
                    timezone={tz}
                    back="/dashboard"
                  />
                ))}
                {grouped.singles.slice(0, 3).map((request) => (
                  <ProviderRequestCard
                    key={request.id}
                    request={request}
                    timezone={tz}
                    back="/dashboard"
                    offer={privateOffer(openRequests.rows, request.id)}
                  />
                ))}
              </div>
              {requests.length > 3 && (
                <Link className="text-link mt-4" href="/dashboard/bookings">
                  {t("dash.seeAll", { count: requests.length })}{" "}
                  <ArrowUpRight size={15} />
                </Link>
              )}
            </Panel>
          )}
          {later.length > 0 && (
            <Panel title={t("home.comingUp")}>
              <div className="row-list">
                {await Promise.all(
                  later.map(async (v) => (
                    <Link key={v.id} href={`/dashboard/bookings/${v.id}`}>
                      <div className="row-main">
                        <strong>
                          {await whenText(v.starts_at, v.ends_at, tz, now)}
                        </strong>
                        <span>
                          {patientName(v)} · {serviceName(v)} · {v.area}
                        </span>
                      </div>
                      <div className="row-end">
                        <Badge status={v.status} />
                      </div>
                    </Link>
                  )),
                )}
              </div>
              <Link className="text-link mt-4" href="/dashboard/bookings">
                {t("dash.allVisits")} <ArrowUpRight size={15} />
              </Link>
            </Panel>
          )}
        </div>
        <div>
          <Panel title={t("nav.earnings")}>
            <div className="mini-stats">
              <div>
                <span>{t("earn.week")}</span>
                <strong>
                  <bdi>{money(totals.week, currency)}</bdi>
                </strong>
              </div>
              <div>
                <span>{t("earn.open")}</span>
                <strong>
                  <bdi>{money(totals.open, currency)}</bdi>
                </strong>
              </div>
            </div>
            <Link className="text-link mt-4" href="/dashboard/earnings">
              {t("today.seeEarnings")} <ArrowUpRight size={15} />
            </Link>
          </Panel>
          <LatestUpdates
            items={
              (n.data ?? []) as {
                id: string;
                title: string;
                created_at: string;
              }[]
            }
            timeZone={tz}
          />
        </div>
      </div>
    </>
  );
}
