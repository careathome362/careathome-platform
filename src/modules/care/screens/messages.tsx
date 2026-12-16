import Link from "next/link";
import { PageHeading, Panel, Empty } from "@/components/care-ui";
import { getI18n } from "@/i18n/server";
import type { ChatThread } from "../types";
import type { SectionProps } from "./types";

export async function MessagesSection({ account }: SectionProps) {
  const { client, profile } = account;
  const { t, dateTime } = await getI18n(profile.role);
  const [{ data: config }, { data, error }] = await Promise.all([
    client.from("settings").select("timezone").single(),
    client.rpc("chat_threads", {}),
  ]);
  const tz = config?.timezone ?? "Asia/Karachi";
  const threads = (Array.isArray(data) ? data : []) as ChatThread[];
  return (
    <>
      <PageHeading title={t("chat.title")} description={t("chat.intro")} />
      <Panel>
        {error ? (
          <p className="notice error">{t("chat.loadError")}</p>
        ) : threads.length ? (
          <div className="request-list">
            {[...threads]
              .sort(
                (a, b) =>
                  b.unread - a.unread ||
                  String(b.last_at ?? "").localeCompare(
                    String(a.last_at ?? ""),
                  ),
              )
              .map((th) => (
                <Link
                  key={th.thread_id}
                  href={
                    (th.kind === "course"
                      ? "/dashboard/courses/"
                      : "/dashboard/bookings/") +
                    th.thread_id +
                    "#chat"
                  }
                  className="security-item course-link"
                >
                  <div className="security-row">
                    <h3>
                      {th.counterpart ?? t("chat.careTeam")} ·{" "}
                      {th.kind === "course"
                        ? t("chat.course")
                        : t("chat.visit")}
                    </h3>
                    {th.unread > 0 && (
                      <span className="status-badge amber">
                        <i />
                        {t("chat.new", { count: th.unread })}
                      </span>
                    )}
                  </div>
                  <p className="muted text-xs">{th.title}</p>
                  <p dir="auto">{th.last_body ?? t("chat.noMessages")}</p>
                  <small>
                    {th.last_at ? dateTime(th.last_at, tz) : ""}
                    {th.read_only ? " · " + t("chat.closed") : ""}
                  </small>
                </Link>
              ))}
          </div>
        ) : (
          <Empty
            title={t("chat.emptyTitle")}
            description={t("chat.emptyText")}
          />
        )}
      </Panel>
    </>
  );
}
