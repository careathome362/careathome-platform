import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PageHeading, Panel, Empty, ActionForm } from "@/components/care-ui";
import { getI18n } from "@/i18n/server";
import { SwipeRow } from "@/components/swipe-row";
import { SubmitButton } from "@/components/submit-button";
import { markAllNotificationsRead } from "@/modules/admin/actions";
import type { SectionProps } from "./types";

// Bodies every notification of a kind shares; the title already says what happened.
const genericBodies = new Set([
  "Open your workspace for the latest visit information.",
  "Open your workspace for the latest care course information.",
  "Open the chat to reply.",
]);
export async function NotificationsSection({ account }: SectionProps) {
  const { client, profile } = account;
  const { t, text, dateTime } = await getI18n();
  const { data: config } = await client.from("settings").select("*").single();
  const tz = config?.timezone ?? "Asia/Karachi";

  const { data } = await client
    .from("notifications")
    .select("*")
    .eq("user_id", profile.id)
    .order("created_at", { ascending: false });
  return (
    <>
      <PageHeading
        title={t("notes.title")}
        description={t("notes.intro")}
        action={
          data?.some((n) => !n.read_at) ? (
            <form action={markAllNotificationsRead}>
              <SubmitButton variant="outline">
                {t("notes.markAll")}
              </SubmitButton>
            </form>
          ) : undefined
        }
      />
      <Panel>
        {data?.length ? (
          data.map((n) => (
            <SwipeRow
              key={n.id}
              hint={t("notes.markRead")}
              disabled={!!n.read_at}
            >
              <article className="activity-item">
                <i />
                <div className="flex-1">
                  <strong>{text(n.title)}</strong>
                  {!genericBodies.has(n.body) && <p>{text(n.body)}</p>}
                  <small>
                    {dateTime(n.created_at, tz)} ·{" "}
                    {n.read_at ? t("notes.read") : t("notes.unread")}
                  </small>
                  {n.booking_id && (
                    <Link
                      href={"/dashboard/bookings/" + n.booking_id}
                      className="text-link mt-3"
                    >
                      {t("card.view")} <ArrowUpRight size={14} />
                    </Link>
                  )}
                  {n.course_id && (
                    <Link
                      href={"/dashboard/courses/" + n.course_id}
                      className="text-link mt-3"
                    >
                      {t("notes.viewCourse")} <ArrowUpRight size={14} />
                    </Link>
                  )}
                </div>
                {!n.read_at && (
                  <ActionForm
                    op="read"
                    fields={{ p_id: n.id }}
                    label={t("notes.markRead")}
                    variant="ghost"
                  />
                )}
              </article>
            </SwipeRow>
          ))
        ) : (
          <Empty
            kind="bell"
            title={t("notes.emptyTitle")}
            description={t("notes.emptyText")}
          />
        )}
      </Panel>
    </>
  );
}
