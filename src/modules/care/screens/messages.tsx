import Link from "next/link";
import { PageHeading, Panel, Empty } from "@/components/care-ui";
import { dateTime } from "@/lib/format";
import type { ChatThread } from "../types";
import type { SectionProps } from "./types";

export async function MessagesSection({ account }: SectionProps) {
  const { client } = account;
  const [{ data: config }, { data, error }] = await Promise.all([
    client.from("settings").select("timezone").single(),
    client.rpc("chat_threads", {}),
  ]);
  const tz = config?.timezone ?? "Asia/Karachi";
  const threads = (Array.isArray(data) ? data : []) as ChatThread[];
  return (
    <>
      <PageHeading
        title="Messages, kept with your care."
        description="Chats with your professional or patient for each visit and care course."
      />
      <Panel>
        {error ? (
          <p className="notice error">
            Messages could not be loaded. Please refresh.
          </p>
        ) : threads.length ? (
          <div className="request-list">
            {threads.map((t) => (
              <Link
                key={t.thread_id}
                href={
                  (t.kind === "course"
                    ? "/dashboard/courses/"
                    : "/dashboard/bookings/") +
                  t.thread_id +
                  "#chat"
                }
                className="security-item course-link"
              >
                <div className="security-row">
                  <h3>
                    {t.counterpart ?? "Your care team"} ·{" "}
                    {t.kind === "course" ? "Care course" : "Visit"}
                  </h3>
                  {t.unread > 0 && (
                    <span className="status-badge amber">
                      <i />
                      {t.unread} new
                    </span>
                  )}
                </div>
                <p className="muted text-xs">{t.title}</p>
                <p dir="auto">{t.last_body ?? "No messages yet"}</p>
                <small>
                  {t.last_at ? dateTime(t.last_at, tz) : ""}
                  {t.read_only ? " · Closed" : ""}
                </small>
              </Link>
            ))}
          </div>
        ) : (
          <Empty
            title="No chats yet"
            description="A chat opens for each visit or care course once the professional accepts it."
          />
        )}
      </Panel>
    </>
  );
}
