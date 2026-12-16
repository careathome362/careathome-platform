import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Panel } from "@/components/care-ui";
import { getI18n } from "@/i18n/server";
import { requestTime, whenLabel } from "./when";
import type { MessageKey } from "@/i18n/messages/en";

type Notification = { id: string; title: string; created_at: string };

/** "Today, 7:00 PM" style label for a visit, in the reader's language. */
export async function whenText(
  role: string,
  startsAt: string,
  endsAt: string,
  timeZone: string,
  now = requestTime(),
) {
  const { t, locale } = await getI18n(role);
  const w = whenLabel(startsAt, endsAt, now, timeZone, locale);
  return t(w.key as MessageKey, w.params);
}

/** The three newest notifications, titles only (their bodies repeat a generic line). */
export async function LatestUpdates({
  role,
  items,
  timeZone,
}: {
  role: string;
  items: Notification[];
  timeZone: string;
}) {
  const { t, text, dateTime } = await getI18n(role);
  return (
    <Panel title={t("dash.latest")}>
      {items.length ? (
        <div className="row-list">
          {items.map((x) => (
            <div key={x.id}>
              <div className="row-main">
                <strong>{text(x.title)}</strong>
                <span>{dateTime(x.created_at, timeZone)}</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">{t("dash.caughtUp")}</p>
      )}
      <Link href="/dashboard/notifications" className="text-link mt-4">
        {t("dash.allNotifications")}{" "}
        <ArrowUpRight size={15} className="flip-rtl" />
      </Link>
    </Panel>
  );
}
