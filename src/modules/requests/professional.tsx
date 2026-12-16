import Link from "next/link";
import { ArrowUpRight, PauseCircle } from "lucide-react";
import { Panel } from "@/components/care-ui";
import { OpenRequestCard } from "@/components/open-request-card";
import { getI18n } from "@/i18n/server";
import { requestTime } from "@/modules/home/when";
import type { OpenRequestRow } from "@/modules/care/types";
import type { SectionProps } from "@/modules/care/screens/types";

type DataClient = SectionProps["account"]["client"];

/** The signed-in professional's open requests (open_requests_for_me) and pause end, if paused. */
export async function loadOpenRequests(client: DataClient) {
  const [rows, pause] = await Promise.all([
    client.rpc("open_requests_for_me", {}),
    client.rpc("my_pause", {}),
  ]);
  return {
    rows: (Array.isArray(rows.data) ? rows.data : []) as OpenRequestRow[],
    pausedUntil:
      typeof pause.data === "string"
        ? pause.data
        : pause.data
          ? String(pause.data)
          : null,
  };
}

/** Offer details for a private request card, when that request is open to the caller. */
export function privateOffer(rows: OpenRequestRow[], booking: string) {
  const r = rows.find((x) => x.booking_id === booking && x.private_request);
  return r
    ? {
        band: { min: r.band_min_minor, max: r.band_max_minor },
        standard: r.standard_price_minor,
        mine: r.my_offer_minor,
      }
    : undefined;
}

/** "Open requests near you" (private requests stay on their own cards), or the pause notice. */
export async function ProfessionalOpenRequests({
  rows,
  pausedUntil,
  timezone,
  currency,
  back,
  limit,
  seeAllHref = "/dashboard/bookings",
}: {
  rows: OpenRequestRow[];
  pausedUntil: string | null;
  timezone: string;
  currency?: string;
  back: string;
  limit?: number;
  seeAllHref?: string;
}) {
  const { t, dateTime } = await getI18n("provider");
  if (pausedUntil)
    return (
      <p className="notice warning mb-5" role="status">
        <PauseCircle size={16} className="inline me-2" aria-hidden="true" />
        {t("openreq.paused", { date: dateTime(pausedUntil, timezone) })}
      </p>
    );
  const open = rows.filter((r) => !r.private_request);
  const shown = limit ? open.slice(0, limit) : open;
  const now = requestTime();
  return (
    <Panel
      title={t("openreq.title")}
      description={t("openreq.intro")}
      className="mb-5"
    >
      {shown.length ? (
        <div className="request-list">
          {shown.map((r) => (
            <OpenRequestCard
              key={r.booking_id}
              row={r}
              timezone={timezone}
              currency={currency}
              back={back}
              minutesLeft={Math.max(
                0,
                Math.ceil((Date.parse(r.open_until) - now) / 60000),
              )}
            />
          ))}
        </div>
      ) : (
        <p className="muted">{t("openreq.empty")}</p>
      )}
      {limit && open.length > limit && (
        <Link className="text-link mt-4" href={seeAllHref}>
          {t("dash.seeAll", { count: open.length })}{" "}
          <ArrowUpRight size={15} className="flip-rtl" />
        </Link>
      )}
    </Panel>
  );
}
