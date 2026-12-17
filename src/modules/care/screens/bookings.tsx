import { getI18n } from "@/i18n/server";
import Link from "next/link";
import { Plus } from "lucide-react";
import {
  PageHeading,
  Panel,
  Empty,
  BookingCard,
  Badge,
} from "@/components/care-ui";
import { money } from "@/lib/utils";
import { ProviderRequestCard } from "@/components/provider-request-card";
import { CourseRequestCard } from "@/components/course-request-card";
import { splitRequests } from "@/modules/courses/display";
import {
  loadOpenRequests,
  privateOffer,
  ProfessionalOpenRequests,
} from "@/modules/requests/professional";
import {
  bookingDisplayLabel,
  bookingStatusLabel,
  isOverdueRequest,
} from "@/modules/bookings/status";
import {
  ADMIN_TABS,
  inAdminTab,
  needsAdmin,
  parseAdminTab,
  groupVisits,
  parseVisitView,
  visitView,
  VISIT_VIEWS,
  type VisitGroup,
} from "@/modules/bookings/views";
import type { Booking, ChatThread, ProviderRequest, Service } from "../types";
import type { SectionProps } from "./types";

const tabLabel = {
  all: "visits.tabAll",
  upcoming: "visits.tabUpcoming",
  past: "visits.tabPast",
  cancelled: "visits.tabCancelled",
} as const;

const adminTabLabel = {
  all: "visits.tabAll",
  action: "visits.tabAction",
  today: "visits.tabToday",
  upcoming: "visits.tabUpcoming",
  past: "visits.groupPast",
  cancelled: "visits.tabCancelled",
} as const;

const groupLabel = {
  late: "visits.groupLate",
  today: "visits.groupToday",
  week: "visits.groupWeek",
  later: "visits.groupLater",
  past: "visits.groupPast",
  cancelled: "visits.groupCancelled",
} as const satisfies Record<VisitGroup, string>;

export async function BookingsSection({ account, query }: SectionProps) {
  const { client, profile } = account;
  const { t, status } = await getI18n();
  const patient = profile.role === "patient";
  const provider = profile.role === "provider";
  const { data: config } = await client.from("settings").select("*").single();
  const tz = config?.timezone ?? "Asia/Karachi";

  const [b, s, p, open, th] = await Promise.all([
    client
      .from("bookings")
      .select("*")
      .order("starts_at", { ascending: false }),
    client.from("services").select("*"),
    client.from("provider_profiles").select("id,public_name"),
    provider
      ? client.rpc("provider_requests", {})
      : Promise.resolve({ data: [] }),
    // Professionals see their patient's name, which the visit's or course's chat carries.
    provider ? client.rpc("chat_threads", {}) : Promise.resolve({ data: [] }),
  ]);
  const openRequests = provider
    ? await loadOpenRequests(client)
    : { rows: [], pausedUntil: null };
  const threads = (Array.isArray(th.data) ? th.data : []) as ChatThread[];
  const personFor = (x: Booking) =>
    provider
      ? (threads.find(
          (c) => c.thread_id === x.id || c.thread_id === x.course_id,
        )?.counterpart ?? undefined)
      : p.data?.find((y) => y.id === x.provider_id)?.public_name;
  const requests = (
    Array.isArray(open.data) ? open.data : []
  ) as ProviderRequest[];
  const { singles, courses } = splitRequests(requests);
  const all = (b.data ?? []) as Booking[];
  // Unanswered requests belong with the care team's queue, not under Pending.
  const matches = (x: Booking, status: string) =>
    status === "Pending Assignment"
      ? x.status === status || isOverdueRequest(x)
      : status === "Requested"
        ? x.status === status && !isOverdueRequest(x)
        : x.status === status;
  // Administrators can narrow the list by words (area, address or visit number), service and dates.
  const admin = profile.role === "admin";
  const words = admin ? (query.q ?? "").trim().toLowerCase().slice(0, 100) : "";
  const day = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
  const from = admin ? day(query.from) : "";
  const until = admin ? day(query.to) : "";
  const service = admin ? (query.service ?? "") : "";
  const localDay = (iso: string) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(iso));
  // Patients and professionals pick a simple tab; administrators keep the full status list.
  const view = admin ? null : parseVisitView(query.view);
  const tab = admin ? parseAdminTab(query.tab) : null;
  const inTab = (x: Booking, k: NonNullable<typeof tab>) =>
    inAdminTab(k, x, isOverdueRequest(x), tz);
  const bookings = all.filter(
    (x) =>
      (!query.status || matches(x, query.status)) &&
      (!view || visitView(x.status) === view) &&
      (!tab || inTab(x, tab)) &&
      (!words ||
        x.id.startsWith(words) ||
        x.area.toLowerCase().includes(words) ||
        x.address.toLowerCase().includes(words)) &&
      (!service || x.service_id === service) &&
      (!from || localDay(x.starts_at) >= from) &&
      (!until || localDay(x.starts_at) <= until),
  );
  const filtered = !!(words || service || from || until);
  const services = (s.data ?? []) as Service[];
  const dayTime = (iso: string) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  const card = (x: Booking) => (
    <BookingCard
      key={x.id}
      booking={x}
      service={services.find((y) => y.id === x.service_id)}
      providerName={personFor(x)}
      timezone={tz}
    />
  );
  return (
    <>
      <PageHeading
        title={patient ? t("visits.titlePatient") : t("visits.titlePro")}
        description={t("visits.intro")}
        action={
          patient && (
            <Link className="primary-link" href="/dashboard/new">
              <Plus size={16} />
              {t("visits.book")}
            </Link>
          )
        }
      />
      {admin ? (
        <nav className="visit-tabs" aria-label={t("visits.tabs")}>
          {[null, ...ADMIN_TABS].map((k) => (
            <Link
              key={k ?? "all"}
              aria-current={tab === k && !query.status ? "page" : undefined}
              href={"/dashboard/bookings" + (k ? "?tab=" + k : "")}
            >
              {t(adminTabLabel[k ?? "all"])}
              <small>
                {k ? all.filter((x) => inTab(x, k)).length : all.length}
              </small>
            </Link>
          ))}
          {query.status && (
            <Link
              aria-current="page"
              href={
                "/dashboard/bookings?status=" + encodeURIComponent(query.status)
              }
            >
              {status(bookingStatusLabel(query.status))}
              <small>
                {all.filter((x) => matches(x, query.status!)).length}
              </small>
            </Link>
          )}
        </nav>
      ) : (
        <nav className="visit-tabs" aria-label={t("visits.tabs")}>
          {[null, ...VISIT_VIEWS].map((v) => (
            <Link
              key={v ?? "all"}
              aria-current={view === v ? "page" : undefined}
              href={"/dashboard/bookings" + (v ? "?view=" + v : "")}
            >
              {t(tabLabel[v ?? "all"])}
              <small>
                {v
                  ? all.filter((x) => visitView(x.status) === v).length
                  : all.length}
              </small>
            </Link>
          ))}
        </nav>
      )}
      {admin && (
        <form className="admin-filters" action="/dashboard/bookings">
          {query.status && (
            <input type="hidden" name="status" value={query.status} />
          )}
          {tab && <input type="hidden" name="tab" value={tab} />}
          <label>
            Search
            <input
              name="q"
              type="search"
              defaultValue={query.q ?? ""}
              maxLength={100}
              placeholder="Area, address or visit number"
            />
          </label>
          <label>
            Service
            <select name="service" defaultValue={service}>
              <option value="">All services</option>
              {((s.data ?? []) as Service[]).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            From
            <input name="from" type="date" defaultValue={from} />
          </label>
          <label>
            To
            <input name="to" type="date" defaultValue={until} />
          </label>
          <button className="primary-link">Filter</button>
          {filtered && (
            <Link
              className="text-link"
              href={
                "/dashboard/bookings" +
                (query.status
                  ? "?status=" + encodeURIComponent(query.status)
                  : tab
                    ? "?tab=" + tab
                    : "")
              }
            >
              Clear filters
            </Link>
          )}
        </form>
      )}
      {admin && filtered && (
        <p className="muted" role="status">
          {bookings.length === 1
            ? "1 visit matches."
            : `${bookings.length} visits match.`}
        </p>
      )}
      {provider && (
        <ProfessionalOpenRequests
          rows={openRequests.rows}
          pausedUntil={openRequests.pausedUntil}
          timezone={tz}
          currency={config?.currency ?? "PKR"}
          back="/dashboard/bookings"
        />
      )}
      {requests.length > 0 && (
        <Panel title={t("dash.requests")} description={t("dash.requestsText")}>
          <div className="request-list">
            {courses.map((group) => (
              <CourseRequestCard
                key={group.courseId}
                courseId={group.courseId}
                requests={group.requests}
                timezone={tz}
                back="/dashboard/bookings"
              />
            ))}
            {singles.map((request) => (
              <ProviderRequestCard
                key={request.id}
                request={request}
                timezone={tz}
                back="/dashboard/bookings"
                offer={privateOffer(openRequests.rows, request.id)}
              />
            ))}
          </div>
        </Panel>
      )}
      <Panel>
        {b.error ? (
          <p className="notice error">{t("visits.loadError")}</p>
        ) : bookings.length && !admin ? (
          groupVisits(bookings, tz).map((group) => (
            <section className="visit-group" key={group.key}>
              <h3 className="visit-group-title">
                {t(groupLabel[group.key])}
                <small>{group.visits.length}</small>
              </h3>
              {group.visits.map(card)}
            </section>
          ))
        ) : bookings.length ? (
          <div className="admin-visits">
            <table>
              <thead>
                <tr>
                  <th scope="col">{t("visits.colWhen")}</th>
                  <th scope="col">{t("visits.colService")}</th>
                  <th scope="col">{t("visits.colPro")}</th>
                  <th scope="col">{t("visits.colArea")}</th>
                  <th scope="col">{t("visits.colStatus")}</th>
                  <th scope="col" className="num">
                    {t("visits.colPrice")}
                  </th>
                  <th scope="col">
                    <span className="sr-only">{t("visits.colAction")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((x) => {
                  const act = needsAdmin(x, isOverdueRequest(x));
                  return (
                    <tr key={x.id} className={act ? "needs" : undefined}>
                      <td>
                        <strong>{dayTime(x.starts_at)}</strong>
                        <small>#{x.id.slice(0, 8).toUpperCase()}</small>
                      </td>
                      <td>
                        {services.find((y) => y.id === x.service_id)?.name ??
                          t("card.visit")}
                      </td>
                      <td>
                        {personFor(x) ?? (
                          <span className="muted">
                            {t("visits.unassigned")}
                          </span>
                        )}
                      </td>
                      <td>{x.area}</td>
                      <td>
                        <Badge
                          status={x.status}
                          label={bookingDisplayLabel(x)}
                        />
                      </td>
                      <td className="num">
                        {money(x.price_minor, x.currency)}
                      </td>
                      <td className="act">
                        <Link
                          className={act ? "primary-link" : "secondary-link"}
                          href={"/dashboard/bookings/" + x.id}
                        >
                          {act
                            ? t(
                                x.status === "Requested" && !x.provider_id
                                  ? "visits.actReview"
                                  : "visits.actAssign",
                              )
                            : t("visits.actOpen")}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            kind="calendar"
            title={t("visits.emptyTitle")}
            description={t("visits.emptyText")}
            href={patient ? "/dashboard/new" : undefined}
            label={t("visits.request")}
          />
        )}
      </Panel>
    </>
  );
}
