import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAccount } from "@/modules/accounts/session";
import { ActionForm, Badge, PageHeading, Panel } from "@/components/care-ui";
import { dateTime } from "@/lib/format";
import type { ConcernReport } from "@/modules/care/types";

/** One concern for administrators: details, outcome, internal notes and, for chats, the reported transcript. */
export default async function ConcernPage({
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
  if (profile.role !== "admin") notFound();
  const [{ data: config }, { data: row }, { data: noteRows }] =
    await Promise.all([
      client.from("settings").select("timezone").single(),
      client.from("concern_reports").select("*").eq("id", id).maybeSingle(),
      client
        .from("concern_notes")
        .select("*")
        .eq("report_id", id)
        .order("created_at"),
    ]);
  const report = row as ConcernReport | null;
  if (!report) notFound();
  const tz = config?.timezone ?? "Asia/Karachi";
  const [{ data: reporter }, transcript, threadCourse] = await Promise.all([
    client
      .from("profiles")
      .select("name,role")
      .eq("id", report.reporter)
      .maybeSingle(),
    report.thread_id
      ? client.rpc("reported_chat", { p_report: id })
      : Promise.resolve({ data: [] }),
    report.thread_id
      ? client
          .from("care_courses")
          .select("id")
          .eq("id", report.thread_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const notes = (noteRows ?? []) as {
    id: string;
    body: string;
    created_at: string;
  }[];
  const messages = (Array.isArray(transcript.data) ? transcript.data : []) as {
    sender_name: string;
    body: string;
    created_at: string;
  }[];
  const target = report.booking_id
    ? {
        href: "/dashboard/bookings/" + report.booking_id,
        label: "Open the visit",
      }
    : report.course_id
      ? {
          href: "/dashboard/courses/" + report.course_id,
          label: "Open the care course",
        }
      : report.thread_id
        ? {
            href:
              (threadCourse.data
                ? "/dashboard/courses/"
                : "/dashboard/bookings/") + report.thread_id,
            label: threadCourse.data
              ? "Open the care course"
              : "Open the visit",
          }
        : null;
  const next =
    report.status === "Open"
      ? ["In review", "Resolved", "Dismissed"]
      : report.status === "In review"
        ? ["Resolved", "Dismissed"]
        : [];
  const back = "/dashboard/concerns/" + id;
  return (
    <>
      <Link href="/dashboard/concerns" className="text-link mb-5">
        ← All concerns
      </Link>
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
      <PageHeading
        eyebrow={report.urgent ? "URGENT SAFETY CONCERN" : "CONCERN"}
        title={report.category}
        description={`Reported ${dateTime(report.created_at, tz)} by ${reporter?.name ?? "a user"} (${reporter?.role ?? "unknown role"})`}
        action={<Badge status={report.status} />}
      />
      <div className="detail-grid">
        <div className="stack">
          <Panel title="What happened">
            <p dir="auto" className="concern-text">
              {report.description}
            </p>
            {target && (
              <Link className="text-link mt-4" href={target.href}>
                {target.label}
              </Link>
            )}
          </Panel>
          {report.thread_id && (
            <Panel
              title="Reported chat"
              description="Opening this chat is recorded in the audit log."
            >
              {messages.length ? (
                messages.map((m, i) => (
                  <div key={i} className="activity-item">
                    <i />
                    <div>
                      <strong>{m.sender_name}</strong>
                      <p dir="auto" className="concern-text">
                        {m.body}
                      </p>
                      <small>{dateTime(m.created_at, tz)}</small>
                    </div>
                  </div>
                ))
              ) : (
                <p className="muted">This chat has no messages.</p>
              )}
            </Panel>
          )}
          <Panel
            title="Internal notes"
            description="Only administrators see these."
          >
            {notes.map((n) => (
              <div key={n.id} className="activity-item">
                <i />
                <div>
                  <p dir="auto" className="concern-text">
                    {n.body}
                  </p>
                  <small>{dateTime(n.created_at, tz)}</small>
                </div>
              </div>
            ))}
            <ActionForm
              op="concern_note"
              fields={{ p_report: id }}
              back={back}
              label="Add note"
            >
              <label>
                Note
                <textarea
                  name="p_body"
                  minLength={3}
                  maxLength={2000}
                  rows={3}
                  required
                />
              </label>
            </ActionForm>
          </Panel>
        </div>
        <div className="stack">
          {report.outcome && (
            <Panel title="Outcome shared with the reporter">
              <p dir="auto" className="concern-text">
                {report.outcome}
              </p>
            </Panel>
          )}
          {next.length > 0 && (
            <Panel title="Update the status">
              <ActionForm
                op="update_concern"
                fields={{ p_report: id }}
                back={back}
                label="Save"
              >
                <label>
                  Status
                  <select name="p_status">
                    {next.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Outcome for the reporter (required to resolve or dismiss)
                  <textarea name="p_outcome" maxLength={1000} rows={3} />
                </label>
              </ActionForm>
            </Panel>
          )}
          <Panel title="Take action">
            <div className="quick-links">
              <Link href="/dashboard/providers">
                Suspend or review a professional
              </Link>
              <Link href="/dashboard/users">Deactivate an account</Link>
              <Link href="/dashboard/reviews">Hide a review</Link>
              {target && (
                <Link href={target.href}>Cancel or reschedule the visit</Link>
              )}
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
