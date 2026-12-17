import { PageHeading, Panel, Empty } from "@/components/care-ui";
import { getI18n } from "@/i18n/server";
import { money } from "@/lib/utils";
import { MonthBars } from "@/components/trend";
import type { SectionProps } from "./types";

/** "2026-12" → "Dec 2026". */
function monthName(value: string) {
  const [year, month] = value.split("-").map(Number);
  if (!year || !month) return value;
  return new Intl.DateTimeFormat("en-GB", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(Date.UTC(year, month - 1, 1));
}

type Month = {
  month: string;
  bookings: number;
  completed: number;
  cancelled: number;
  paid_minor: number;
};
type Summary = {
  patients: number;
  professionals: number;
  verified_professionals: number;
  pending_professionals: number;
  bookings: number;
  completed: number;
  cancelled: number;
  upcoming: number;
  average_rating: number | null;
  reviews: number;
  currency: string;
  paid_minor: number;
  refunded_minor: number;
  months: Month[];
};

/** The platform owner's business overview (SRS 2.3, UC-17, FR-080): totals only, no names or care records. */
export async function BusinessSection({ account }: SectionProps) {
  const { client } = account;
  const { t } = await getI18n();
  const { data, error } = await client.rpc("owner_summary", {});
  const s = data as Summary | null;
  const rate = (part: number, whole: number) =>
    whole ? Math.round((part / whole) * 100) + "%" : "—";
  return (
    <>
      <PageHeading
        title={t("business.title")}
        description={t("business.intro")}
      />
      {error || !s ? (
        <Panel>
          <Empty
            kind="chart"
            title={t("business.unavailable")}
            description={t("business.unavailableText")}
          />
        </Panel>
      ) : (
        <div className="stack">
          <Panel title={t("business.people")}>
            <div className="mini-stats" data-testid="business-people">
              <div>
                <span>{t("business.patients")}</span>
                <strong>{s.patients}</strong>
              </div>
              <div>
                <span>{t("business.professionals")}</span>
                <strong>{s.professionals}</strong>
              </div>
              <div>
                <span>{t("business.verified")}</span>
                <strong>{s.verified_professionals}</strong>
              </div>
              <div>
                <span>{t("business.pending")}</span>
                <strong>{s.pending_professionals}</strong>
              </div>
            </div>
          </Panel>
          <Panel title={t("business.visits")}>
            <div className="mini-stats">
              <div>
                <span>{t("business.booked")}</span>
                <strong>{s.bookings}</strong>
              </div>
              <div>
                <span>{t("business.completed")}</span>
                <strong>
                  {s.completed} · {rate(s.completed, s.bookings)}
                </strong>
              </div>
              <div>
                <span>{t("business.cancelled")}</span>
                <strong>
                  {s.cancelled} · {rate(s.cancelled, s.bookings)}
                </strong>
              </div>
              <div>
                <span>{t("business.upcoming")}</span>
                <strong>{s.upcoming}</strong>
              </div>
              <div>
                <span>{t("business.rating")}</span>
                <strong>
                  {s.average_rating ?? "—"} ·{" "}
                  {t("business.reviews", { count: s.reviews })}
                </strong>
              </div>
            </div>
          </Panel>
          <Panel
            title={t("business.money")}
            description={t("business.moneyText")}
          >
            <div className="mini-stats">
              <div>
                <span>{t("business.paid")}</span>
                <strong>{money(s.paid_minor, s.currency)}</strong>
              </div>
              <div>
                <span>{t("business.refunded")}</span>
                <strong>{money(s.refunded_minor, s.currency)}</strong>
              </div>
            </div>
          </Panel>
          <Panel title={t("business.months")}>
            {s.months.length > 0 && (
              <MonthBars
                label={t("business.chartLabel")}
                months={s.months.map((m) => monthName(m.month))}
                series={[
                  {
                    name: t("business.booked"),
                    values: s.months.map((m) => m.bookings),
                    className: "bar-a",
                  },
                  {
                    name: t("business.completed"),
                    values: s.months.map((m) => m.completed),
                    className: "bar-b",
                  },
                ]}
              />
            )}
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{t("business.month")}</th>
                    <th>{t("business.booked")}</th>
                    <th>{t("business.completed")}</th>
                    <th>{t("business.cancelled")}</th>
                    <th>{t("business.paid")}</th>
                  </tr>
                </thead>
                <tbody>
                  {s.months.map((m) => (
                    <tr key={m.month}>
                      <td data-label={t("business.month")}>{m.month}</td>
                      <td data-label={t("business.booked")}>{m.bookings}</td>
                      <td data-label={t("business.completed")}>
                        {m.completed}
                      </td>
                      <td data-label={t("business.cancelled")}>
                        {m.cancelled}
                      </td>
                      <td data-label={t("business.paid")}>
                        {money(m.paid_minor, s.currency)}
                      </td>
                    </tr>
                  ))}
                  {!s.months.length && (
                    <tr>
                      <td colSpan={5}>{t("business.noMonths")}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}
    </>
  );
}
