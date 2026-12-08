import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAccount } from "@/modules/accounts/session";
import {
  ActionForm,
  Badge,
  ConfirmAction,
  PageHeading,
  Panel,
} from "@/components/care-ui";
import { CourseProgress } from "@/components/course-progress";
import { CourseRequestCard } from "@/components/course-request-card";
import { ChatPanel } from "@/components/chat-panel";
import { ReportConcern } from "@/components/report-concern";
import { getI18n } from "@/i18n/server";
import { preferenceText, weekdayText } from "@/i18n/labels";
import {
  bookingDisplayLabel,
  isOverdueRequest,
  startsInFuture,
} from "@/modules/bookings/status";


import type {
  Booking,
  ChatMessage,
  ChatThread,
  CourseOverview,
  ProviderRequest,
} from "@/modules/care/types";

export default async function CoursePage({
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
  // Doctors and platform owners have no visit access (SRS 2.3).
  if (profile.role === "doctor" || profile.role === "owner") notFound();
  const { t, text, dateTime } = await getI18n(profile.role);
  const [{ data: config }, overview] = await Promise.all([
    client
      .from("settings")
      .select("timezone,cancellation_cutoff_hours")
      .single(),
    client.rpc("course_overview", { p_course: id }),
  ]);
  const tz = config?.timezone ?? "Asia/Karachi";
  const course = (Array.isArray(overview.data) ? overview.data : [])[0] as
    CourseOverview | undefined;
  const back = "/dashboard/courses/" + id;
  const notices = (
    <>
      <Link href="/dashboard/courses" className="text-link mb-5">
        {t("course.allCourses")}
      </Link>
      {q.message && (
        <p className="notice" role="status">
                    {text(q.message)}
        </p>
      )}
      {q.error && (
        <p className="notice error" role="alert">
                    {text(q.error)}
        </p>
      )}
    </>
  );

  if (!course) {
    // A professional reads a course request only through the safe request view.
    if (profile.role !== "provider") notFound();
    const { data: open } = await client.rpc("provider_requests", {});
    const mine = ((Array.isArray(open) ? open : []) as ProviderRequest[])
      .filter((r) => r.course_id === id)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    return (
      <>
        {notices}
        {mine.length ? (
          <>
            <PageHeading
              eyebrow={t("course.requestEyebrow")}
              title={t("course.requestTitle")}
              description={t("course.requestText")}
            />
            <CourseRequestCard
              courseId={id}
              requests={mine}
              timezone={tz}
              back={back}
            />
          </>
        ) : (
          <>
            <PageHeading
              eyebrow={t("course.eyebrow")}
              title={t("visit.closedTitle")}
              description={t("visit.closedText")}
            />
            <Link className="primary-link" href="/dashboard/courses">
              {t("course.back")}
            </Link>
          </>
        )}
      </>
    );
  }

  const { data: rows } = await client
    .from("bookings")
    .select("*")
    .eq("course_id", id)
    .order("starts_at");
  const visits = (rows ?? []) as Booking[];
  const queue = visits.filter(
    (v) =>
      startsInFuture(v.starts_at) &&
      (["Pending Assignment", "Reassignment Required"].includes(v.status) ||
        isOverdueRequest(v)),
  );
  const admin = profile.role === "admin",
    patient = profile.role === "patient";
  const canHandOver = queue.length > 0 && (admin || patient);
  const [candidates, declines] = canHandOver
    ? await Promise.all([
        client.rpc("course_candidates", {
          p_service: queue[0].service_id,
          p_area: queue[0].area,
          p_starts: queue.map((v) => v.starts_at),
          p_gender: queue[0].gender_preference,
        }),
        client.from("booking_declines").select("provider_id,reason,booking_id"),
      ])
    : [{ data: [] }, { data: [] }];
  const visitIds = new Set(visits.map((v) => v.id));
  const declined = (
    (declines.data ?? []) as {
      provider_id: string;
      reason: string;
      booking_id: string;
    }[]
  ).filter((d) => visitIds.has(d.booking_id));
  const declinedIds = new Set(declined.map((d) => d.provider_id));
  const lapsed = new Set(
    queue.filter((v) => isOverdueRequest(v)).map((v) => v.provider_id),
  );
  const options = (
    (Array.isArray(candidates.data) ? candidates.data : []) as {
      id: string;
      public_name: string;
    }[]
  ).filter((p) => !declinedIds.has(p.id) && !lapsed.has(p.id));
  const open = !["Completed", "Cancelled"].includes(course.status);
  const [chatRows, chatList] =
    patient || profile.role === "provider"
      ? await Promise.all([
          client.rpc("chat_messages_for", { p_thread: id }),
          client.rpc("chat_threads", {}),
        ])
      : [{ data: [] }, { data: [] }];
  const chatThread = (
    (Array.isArray(chatList.data) ? chatList.data : []) as ChatThread[]
  ).find((t) => t.thread_id === id);

  return (
    <>
      {notices}
      <PageHeading
        eyebrow={t("course.eyebrow")}
        title={course.service_name}
        description={[
                    weekdayText(t, course.weekdays),
          t("progress.from", { time: dateTime(course.first_start, tz) }),
          tz,
                    preferenceText(t, visits[0]?.gender_preference),
        ]
          .filter(Boolean)
          .join(" · ")}
      />
      <div className="detail-grid">
        <div className="stack">
          <Panel title={t("course.progress")}>
            <CourseProgress course={course} timezone={tz} />
          </Panel>
          <Panel title={t("course.visits")}>
            {visits.map((v, i) => (
              <Link
                key={v.id}
                href={"/dashboard/bookings/" + v.id}
                className="activity-item course-link"
              >
                <i />
                <div>
                  <strong>
                                        {t("course.visitOf", { n: i + 1, count: visits.length })}
                  </strong>
                  <p>{dateTime(v.starts_at, tz)}</p>
                  <Badge status={v.status} label={bookingDisplayLabel(v)} />
                </div>
              </Link>
            ))}
          </Panel>
          {chatThread && (
            <Panel id="chat" title={t("chatp.label")}>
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
        </div>
        <div className="stack">
          {canHandOver && patient && (
            <Panel title={t("visit.chooseOther")}>
              {options.length ? (
                <ActionForm
                  op="choose_course"
                  fields={{ p_course: id }}
                  back={back}
                  label={t("course.sendRequest")}
                >
                  <label>
                    {t("course.freeEveryDate")}
                    <select name="p_provider" required>
                      {options.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.public_name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <small>
                    {t("course.mustAccept")}
                  </small>
                </ActionForm>
              ) : (
                <p className="notice">
                  {t("course.noneFree")}
                </p>
              )}
            </Panel>
          )}
          {canHandOver && admin && (
            <Panel title="Offer the course to a professional">
              {declined.length > 0 && (
                <div className="mb-4">
                  <p className="text-xs font-semibold">Declined</p>
                  {[
                    ...new Map(
                      declined.map((d) => [d.provider_id, d]),
                    ).values(),
                  ].map((d) => (
                    <p className="muted text-xs" key={d.provider_id}>
                      {d.reason}
                    </p>
                  ))}
                </div>
              )}
              {options.length ? (
                <ActionForm
                  op="offer_course"
                  fields={{ p_course: id }}
                  back={back}
                  label="Send offer"
                >
                  <label>
                    {t("course.freeEveryDate")}
                    <select name="p_provider" required>
                      {options.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.public_name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Note
                    <input
                      name="p_reason"
                      defaultValue="Availability reviewed for every date"
                      minLength={3}
                      maxLength={500}
                      required
                    />
                  </label>
                  <small>
                    The professional must accept before the visits are
                    confirmed.
                  </small>
                </ActionForm>
              ) : (
                <p className="notice">
                  No professional is free on every remaining date. Reschedule
                  visits or cancel the course.
                </p>
              )}
            </Panel>
          )}
          {(patient || profile.role === "provider") && (
            <Panel title={t("visit.notRight")}>
              <div className="stack">
                <ReportConcern course={id} back={back} />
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
          {open && (admin || patient) && (
            <Panel title={t("course.cancelTitle")}>
              <ConfirmAction
                summary={t("course.cancelSummary")}
                warning={
                  admin
                    ? t("course.cancelAll")
                    : t("course.cancelWindow", { hours: config?.cancellation_cutoff_hours ?? 24 })
                }
                op="cancel_course"
                fields={{ p_course: id }}
                back={back}
                label={t("course.cancelYes")}
                variant="outline"
              >
                <label>
                  Reason
                  <input
                    name="p_reason"
                    minLength={3}
                    maxLength={500}
                    required
                  />
                </label>
              </ConfirmAction>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
