import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PageHeading, Panel, Empty, ActionForm } from "@/components/care-ui";
import { getI18n } from "@/i18n/server";
import type { SectionProps } from "./types";

export async function NotificationsSection({ account }: SectionProps) {
  const { client, profile } = account;
  const { t, text, dateTime } = await getI18n(profile.role);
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
      />
      <Panel>
        {data?.length ? (
          data.map((n) => (
            <article className="activity-item" key={n.id}>
              <i />
              <div className="flex-1">
                                <strong>{text(n.title)}</strong>
                <p>{text(n.body)}</p>
                <small>
                  {dateTime(n.created_at, tz)} · {n.read_at ? t("notes.read") : t("notes.unread")}
                </small>
                {n.booking_id && (
                  <Link
                    href={"/dashboard/bookings/" + n.booking_id}
                    className="text-link mt-3"
                  >
                    {t("card.view")} <ArrowUpRight size={14} className="flip-rtl" />
                  </Link>
                )}
                {n.course_id && (
                  <Link
                    href={"/dashboard/courses/" + n.course_id}
                    className="text-link mt-3"
                  >
                    {t("notes.viewCourse")} <ArrowUpRight size={14} className="flip-rtl" />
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
          ))
        ) : (
          <Empty
            title={t("notes.emptyTitle")}
            description={t("notes.emptyText")}
          />
        )}
      </Panel>
    </>
  );
}
