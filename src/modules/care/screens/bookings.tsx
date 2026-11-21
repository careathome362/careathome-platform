import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeading, Panel, Empty, BookingCard } from "@/components/care-ui";
import { ProviderRequestCard } from "@/components/provider-request-card";
import { CourseRequestCard } from "@/components/course-request-card";
import { splitRequests } from "@/modules/courses/display";
import {
  bookingStatusLabel,
  isOverdueRequest,
} from "@/modules/bookings/status";
import type { Booking, ProviderRequest, Service } from "../types";
import type { SectionProps } from "./types";

export async function BookingsSection({ account, query }: SectionProps) {
  const { client, profile } = account;
  const patient = profile.role === "patient";
  const provider = profile.role === "provider";
  const { data: config } = await client.from("settings").select("*").single();
  const tz = config?.timezone ?? "Asia/Karachi";

  const [b, s, p, open] = await Promise.all([
    client
      .from("bookings")
      .select("*")
      .order("starts_at", { ascending: false }),
    client.from("services").select("*"),
    client.from("provider_profiles").select("id,public_name"),
    provider
      ? client.rpc("provider_requests", {})
      : Promise.resolve({ data: [] }),
  ]);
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
            ? "Your visits, thoughtfully arranged."
            : "Every visit. Every next step."
        }
        description="Follow requests, confirmed appointments, and completed care in one place."
        action={
          patient && (
            <Link className="primary-link" href="/dashboard/new">
              <Plus size={16} />
              Book a visit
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
            {s ? bookingStatusLabel(s) : "All visits"}{" "}
            <small>
              ({s ? all.filter((x) => matches(x, s)).length : all.length})
            </small>
          </Link>
        ))}
      </div>
      {requests.length > 0 && (
        <Panel
          title="Requests for you"
          description="Accept or decline before the respond-by time."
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
              />
            ))}
          </div>
        </Panel>
      )}
      <Panel>
        {b.error ? (
          <p className="notice error">
            Visits could not be loaded. Please refresh.
          </p>
        ) : bookings.length ? (
          bookings.map((b) => (
            <BookingCard
              key={b.id}
              booking={b}
              service={(s.data as Service[])?.find(
                (x) => x.id === b.service_id,
              )}
              providerName={
                p.data?.find((x) => x.id === b.provider_id)?.public_name
              }
              timezone={tz}
            />
          ))
        ) : (
          <Empty
            title="A little space in your schedule"
            description="Visits matching this view will appear here."
            href={patient ? "/dashboard/new" : undefined}
            label="Request a visit"
          />
        )}
      </Panel>
    </>
  );
}
