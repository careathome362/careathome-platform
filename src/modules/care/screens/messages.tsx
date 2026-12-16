import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { PageHeading, Panel, Empty, Avatar } from "@/components/care-ui";
import { getI18n } from "@/i18n/server";
import { requestTime } from "@/modules/home/when";
import type { ChatThread } from "../types";
import type { SectionProps } from "./types";

/** "9:41 PM" for today, "16 Dec" for earlier messages, like a phone's inbox. */
function inboxTime(value: string, timeZone: string, now: number) {
  const day = (v: number) =>
    new Intl.DateTimeFormat("en-CA", { timeZone, dateStyle: "short" }).format(
      v,
    );
  const at = new Date(value).getTime();
  return new Intl.DateTimeFormat(
    "en-GB",
    day(at) === day(now)
      ? { timeZone, hour: "numeric", minute: "2-digit", hour12: true }
      : { timeZone, day: "numeric", month: "short" },
  ).format(at);
}

function threadHref(th: ChatThread) {
  return (
    (th.kind === "course" ? "/dashboard/courses/" : "/dashboard/bookings/") +
    th.thread_id +
    "#chat"
  );
}

export async function MessagesSection({ account }: SectionProps) {
  const { client } = account;
  const { t, shortDate } = await getI18n();
  const [{ data: config }, { data, error }] = await Promise.all([
    client.from("settings").select("timezone").single(),
    client.rpc("chat_threads", {}),
  ]);
  const tz = config?.timezone ?? "Asia/Karachi";
  const now = requestTime();
  const threads = (Array.isArray(data) ? data : []) as ChatThread[];
  // Conversations with messages first (unread on top, newest next); chats nobody has used yet
  // collapse into one short list instead of a wall of identical "No messages yet" cards.
  const active = threads
    .filter((th) => th.last_at)
    .sort(
      (a, b) =>
        Number(b.unread > 0) - Number(a.unread > 0) ||
        String(b.last_at).localeCompare(String(a.last_at)),
    );
  const quiet = threads.filter((th) => !th.last_at && !th.read_only);
  const name = (th: ChatThread) => th.counterpart ?? t("chat.careTeam");
  const kind = (th: ChatThread) =>
    (th.kind === "course" ? t("chat.course") : t("chat.visit")) +
    (th.starts_at ? " · " + shortDate(th.starts_at, tz) : "");
  return (
    <>
      <PageHeading title={t("chat.title")} description={t("chat.intro")} />
      {error ? (
        <Panel>
          <p className="notice error">{t("chat.loadError")}</p>
        </Panel>
      ) : !threads.length ? (
        <Panel>
          <Empty
            kind="messages"
            title={t("chat.emptyTitle")}
            description={t("chat.emptyText")}
          />
        </Panel>
      ) : (
        <>
          {active.length > 0 && (
            <Panel title={t("chat.conversations")}>
              <ul className="inbox" aria-label={t("chat.conversations")}>
                {active.map((th) => (
                  <li key={th.thread_id}>
                    <Link
                      href={threadHref(th)}
                      className={"inbox-row" + (th.unread ? " unread" : "")}
                    >
                      <Avatar
                        name={name(th)}
                        userId={
                          th.counterpart_role === "provider"
                            ? th.counterpart_id
                            : null
                        }
                      />
                      <span className="inbox-main">
                        <span className="inbox-top">
                          <strong>{name(th)}</strong>
                          <time dateTime={th.last_at ?? undefined}>
                            {inboxTime(th.last_at!, tz, now)}
                          </time>
                        </span>
                        <span className="inbox-sub">
                          {th.title} · {kind(th)}
                          {th.read_only ? " · " + t("chat.closed") : ""}
                        </span>
                        <span className="inbox-preview" dir="auto">
                          {th.last_body}
                        </span>
                      </span>
                      {th.unread > 0 && (
                        <span className="inbox-count">
                          {th.unread}
                          <span className="sr-only">
                            {" "}
                            {t("chat.new", { count: th.unread })}
                          </span>
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {quiet.length > 0 && (
            <Panel
              title={t("chat.startTitle")}
              description={t("chat.startText")}
            >
              <ul className="inbox compact">
                {quiet.map((th) => (
                  <li key={th.thread_id}>
                    <Link href={threadHref(th)} className="inbox-row">
                      <Avatar
                        size="small"
                        name={name(th)}
                        userId={
                          th.counterpart_role === "provider"
                            ? th.counterpart_id
                            : null
                        }
                      />
                      <span className="inbox-main">
                        <strong>{name(th)}</strong>
                        <span className="inbox-sub">
                          {th.title} · {kind(th)}
                        </span>
                      </span>
                      <span className="inbox-go">
                        <MessageCircle size={16} /> {t("chat.say")}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </>
      )}
    </>
  );
}
