import { getI18n } from "@/i18n/server";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeading, Panel, Empty, BookingCard } from "@/components/care-ui";
import { ProviderRequestCard } from "@/components/provider-request-card";
import { CourseRequestCard } from "@/components/course-request-card";
import { splitRequests } from "@/modules/courses/display";
import { loadOpenRequests, privateOffer, ProfessionalOpenRequests } from "@/modules/requests/professional";
import {
  bookingStatusLabel,
  isOverdueRequest,
} from "@/modules/bookings/status";
import type { Booking, ChatThread, ProviderRequest, Service } from "../types";
import type { SectionProps } from "./types";

export async function BookingsSection({ account, query }: SectionProps) {
  const { client, profile } = account;
  const { t, status } = await getI18n(profile.role);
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
  const openRequests = provider ? await loadOpenRequests(client) : { rows: [], pausedUntil: null };
  const threads = (Array.isArray(th.data) ? th.data : []) as ChatThread[];
  const personFor = (x: Booking) =>
    provider
      ? threads.find((c) => c.thread_id === x.id || c.thread_id === x.course_id)?.counterpart ?? undefined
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
  const bookings = all.filter((x) => !query.status || matches(x, query.status));
  return (
    <>
      <PageHeading
        title={
          patient
            ? t("visits.titlePatient")
            : t("visits.titlePro")
        }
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
      <div className="filter-row">
        {[
          "",
          "Requested",
          "Pending Assignment",
          "Confirmed",
          "In Progress",
          "Completed",
          "Cancelled",
          "Reassignment Required",
        ].map((s) => (
          <Link
            key={s}
            aria-current={(query.status ?? "") === s}
            href={
              "/dashboard/bookings" +
              (s ? "?status=" + encodeURIComponent(s) : "")
            }
          >
            {s ? status(bookingStatusLabel(s)) : t("visits.all")}{" "}
            <small>
              ({s ? all.filter((x) => matches(x, s)).length : all.length})
            </small>
          </Link>
        ))}
      </div>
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
        <Panel
          title={t("dash.requests")}
          description={t("dash.requestsText")}
        >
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
          <p className="notice error">
            {t("visits.loadError")}
          </p>
        ) : bookings.length ? (
          bookings.map((b) => (
            <BookingCard
              key={b.id}
              booking={b}
              service={(s.data as Service[])?.find(
                (x) => x.id === b.service_id,
              )}
              providerName={personFor(b)}
              timezone={tz}
            />
          ))
        ) : (
          <Empty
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
