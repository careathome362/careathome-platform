import Link from "next/link";
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileHeart,
  Plus,
  ArrowUpRight,
  Files,
  MessageCircle,
  HeartHandshake,
  ShieldCheck,
} from "lucide-react";
import { requireAccount } from "@/modules/accounts/session";
import { PageHeading, Panel, Empty, BookingCard } from "@/components/care-ui";
import { ProviderRequestCard } from "@/components/provider-request-card";
import { CourseRequestCard } from "@/components/course-request-card";
import { splitRequests } from "@/modules/courses/display";
import { getI18n } from "@/i18n/server";
import type {
  Booking,
  ProviderRequest,
  Service,
  Settings,
} from "@/modules/care/types";
export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const query = await searchParams;
  const { client, profile } = await requireAccount();
  const { t, text, dateTime } = await getI18n(profile.role);
  const [b, s, n, r, settings, open] = await Promise.all([
    client.from("bookings").select("*").order("starts_at"),
    client.from("services").select("*"),
    client
      .from("notifications")
      .select("*")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(4),
    client.from("session_records").select("id", { count: "exact", head: true }),
    client.from("settings").select("*").single(),
    profile.role === "provider"
      ? client.rpc("provider_requests", {})
      : Promise.resolve({ data: [] }),
  ]);
  const requests = (
    Array.isArray(open.data) ? open.data : []
  ) as ProviderRequest[];
  const grouped = splitRequests(requests);
  const bookings = (b.data ?? []) as Booking[];
  const services = (s.data ?? []) as Service[];
  const config = settings.data as Settings;
  const upcoming = bookings.filter((v) =>
    ["Confirmed", "In Progress"].includes(v.status),
  );
  const pending = bookings.filter((v) =>
    ["Requested", "Pending Assignment", "Reassignment Required"].includes(
      v.status,
    ),
  );
  const patient = profile.role === "patient",
    admin = profile.role === "admin";
  const adminCounts = admin
    ? await Promise.all([
        client.from("profiles").select("id", { count: "exact", head: true }),
        client
          .from("provider_profiles")
          .select("id", { count: "exact", head: true })
          .eq("verification", "Verified"),
        client
          .from("bookings")
          .select("id", { count: "exact", head: true })
          .eq("status", "Cancelled"),
        client
          .from("support_requests")
          .select("id", { count: "exact", head: true })
          .neq("status", "Resolved"),
        client
          .from("provider_profiles")
          .select("id")
          .eq("verification", "Pending"),
        client
          .from("credentials")
          .select("provider_id")
          .eq("review_status", "Waiting"),
      ])
    : null;
  // Applications and documents waiting for review are the admin's most common next task.
  const awaitingReview = adminCounts
    ? new Set([
        ...((adminCounts[4].data ?? []) as { id: string }[]).map((x) => x.id),
        ...((adminCounts[5].data ?? []) as { provider_id: string }[]).map((x) => x.provider_id),
      ]).size
    : 0;
  const metrics = [
    {
      label: admin ? t("dash.totalBookings") : t("dash.upcoming"),
      value: admin ? bookings.length : upcoming.length,
      icon: CalendarDays,
            note: admin ? t("dash.across") : t("dash.confirmedTeam"),
    },
    {
      label: t("dash.completed"),
      value: bookings.filter((v) => v.status === "Completed").length,
      icon: CheckCircle2,
      note: t("dash.stepForward"),
    },
    {
      label: admin ? t("dash.needsCoordination") : t("dash.awaiting"),
      value: pending.length,
      icon: Clock3,
      note: t("dash.coordinating"),
    },
    {
      label: admin ? t("dash.activeServices") : t("dash.careRecords"),
      value: admin ? services.filter((s) => s.active).length : (r.count ?? 0),
      icon: admin ? ShieldCheck : FileHeart,
            note: admin ? t("dash.inCatalogue") : t("dash.documented"),
    },
  ];
  return (
    <>
      {query.message && (
        <p className="notice" role="status">
                    {text(query.message)}
        </p>
      )}
      <PageHeading
        eyebrow={
          admin
            ? t("dash.eyebrowAdmin")
            : patient
              ? t("dash.eyebrowPatient")
              : t("dash.eyebrowPro")
        }
        title={t("dash.hello", { name: profile.name.split(" ")[0] })}
        description={
          admin
            ? t("dash.introAdmin")
            : patient
              ? t("dash.introPatient")
              : t("dash.introPro")
        }
        action={
          patient ? (
            <Link className="primary-link" href="/dashboard/new">
              <Plus size={16} />
              {t("help.bookLabel")}
            </Link>
          ) : (
            <Link
              className="primary-link"
              href={
                admin
                  ? "/dashboard/providers" +
                    (awaitingReview ? "?status=Needs%20review" : "")
                  : "/dashboard/schedule"
              }
            >
              {admin
                ? awaitingReview
                  ? t("dash.reviewWaiting", { count: awaitingReview })
                  : t("dash.review")
                : t("dash.availability")}
              <ArrowUpRight size={16} />
            </Link>
          )
        }
      />
      {b.error && (
        <p className="notice error" role="alert">
          {t("dash.loadError")}
        </p>
      )}
      <div className="metric-grid">
        {metrics.map((m) => (
          <div className="metric-card" key={m.label}>
            <div className="metric-top">
              <span>{m.label}</span>
              <m.icon />
            </div>
            <strong>{m.value.toString().padStart(2, "0")}</strong>
            <small>{m.note}</small>
          </div>
        ))}
      </div>
      {adminCounts && (
        <div className="metric-grid">
                    {[
            t("dash.registered"),
            t("dash.verified"),
            t("dash.cancelled"),
            t("dash.openSupport"),
          ].map((label, i) => (
            <div className="metric-card" key={label}>
              <div className="metric-top">{label}</div>
              <strong>
                {adminCounts[i].error ? "—" : (adminCounts[i].count ?? 0)}
              </strong>
              <small>{t("dash.liveCount")}</small>
            </div>
          ))}
        </div>
      )}
      <div className="overview-grid">
        <div>
          <div className="welcome-banner">
            <div>
              <p className="eyebrow">{t("dash.pace")}</p>
              <h2>
                {admin
                  ? t("dash.bannerAdmin")
                  : patient
                    ? t("dash.bannerPatient")
                    : t("dash.bannerPro")}
              </h2>
              <p>
                {admin
                  ? t("dash.bannerAdminText")
                  : t("dash.bannerText")}
              </p>
            </div>
            <HeartHandshake />
          </div>
          {requests.length > 0 && (
            <Panel
              title={t("dash.requests")}
              description={t("dash.requestsText")}
            >
              <div className="request-list">
                {grouped.courses.slice(0, 2).map((group) => (
                  <CourseRequestCard
                    key={group.courseId}
                    courseId={group.courseId}
                    requests={group.requests}
                    timezone={config?.timezone ?? "Asia/Karachi"}
                    back="/dashboard/bookings"
                  />
                ))}
                {grouped.singles.slice(0, 3).map((request) => (
                  <ProviderRequestCard
                    key={request.id}
                    request={request}
                    timezone={config?.timezone ?? "Asia/Karachi"}
                    back="/dashboard/bookings"
                  />
                ))}
              </div>
              {requests.length > 3 && (
                <Link className="text-link mt-4" href="/dashboard/bookings">
                  {t("dash.seeAll", { count: requests.length })} <ArrowUpRight size={14} className="flip-rtl" />
                </Link>
              )}
            </Panel>
          )}
          <Panel
            title={admin ? t("dash.needingAttention") : t("dash.nextVisits")}
            description={config?.timezone ?? "Asia/Karachi"}
          >
            {(admin ? pending : upcoming).length ? (
              (admin ? pending : upcoming)
                .slice(0, 4)
                .map((v) => (
                  <BookingCard
                    key={v.id}
                    booking={v}
                    service={services.find((s) => s.id === v.service_id)}
                    timezone={config?.timezone}
                  />
                ))
            ) : (
              <Empty
                title={
                  patient
                    ? t("dash.emptyPatient")
                    : t("dash.emptyPro")
                }
                description={
                  patient
                    ? t("dash.emptyPatientText")
                    : t("dash.emptyProText")
                }
                href={patient ? "/services" : "/dashboard/bookings"}
                label={patient ? t("dash.exploreServices") : t("dash.allBookings")}
              />
            )}
            <Link className="text-link mt-4" href="/dashboard/bookings">
              {t("dash.allVisits")} <ArrowUpRight size={14} className="flip-rtl" />
            </Link>
          </Panel>
        </div>
        <div className="stack">
          <Panel title={t("dash.closer")}>
            <div className="quick-links">
              {(admin
                ? [
                    [
                      "/dashboard/providers",
                      t("dash.qReviewApps"),
                      ShieldCheck,
                    ],
                    [
                      "/dashboard/bookings",
                      t("dash.qCoordinate"),
                      CalendarDays,
                    ],
                    [
                      "/dashboard/support",
                      t("dash.qResolve"),
                      MessageCircle,
                    ],
                  ]
                : patient
                  ? [
                      [
                        "/dashboard/records",
                        t("dash.qTimeline"),
                        FileHeart,
                      ],
                      ["/dashboard/reports", t("dash.qReport"), Files],
                      [
                        "/dashboard/support",
                        t("dash.qAsk"),
                        MessageCircle,
                      ],
                    ]
                  : [
                      [
                        "/dashboard/profile",
                        t("dash.qProfile"),
                        ShieldCheck,
                      ],
                      [
                        "/dashboard/records",
                        t("dash.qRecords"),
                        FileHeart,
                      ],
                      [
                        "/dashboard/schedule",
                        t("dash.qAvailability"),
                        CalendarDays,
                      ],
                    ]
              ).map(([href, label, Icon]) => {
                const I = Icon as typeof CalendarDays;
                return (
                  <Link key={String(href)} href={String(href)}>
                    <I />
                    {String(label)}
                                        <ArrowUpRight className="flip-rtl" />
                  </Link>
                );
              })}
            </div>
          </Panel>
          <Panel title={t("dash.latest")}>
            {n.data?.length ? (
              n.data.map((x) => (
                <div className="activity-item" key={x.id}>
                  <i />
                  <div>
                                        <strong>{text(x.title)}</strong>
                    <p>{text(x.body)}</p>
                    <small>{dateTime(x.created_at, config?.timezone)}</small>
                  </div>
                </div>
              ))
            ) : (
              <p className="muted text-xs">
                {t("dash.caughtUp")}
              </p>
            )}
            <Link href="/dashboard/notifications" className="text-link mt-5">
              {t("dash.allNotifications")} <ArrowUpRight size={14} className="flip-rtl" />
            </Link>
          </Panel>
        </div>
      </div>
    </>
  );
}
