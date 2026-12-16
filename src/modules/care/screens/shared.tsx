import Link from "next/link";
import { PageHeading, Panel, Empty, Badge } from "@/components/care-ui";
import { ReportView } from "@/components/report-view";
import { getI18n } from "@/i18n/server";
import { dateLabel } from "@/modules/verification/checklist";
import type { Report } from "../types";
import type { SectionProps } from "./types";

type SharedRow = {
  share_id: string;
  report_id: string;
  patient_name: string;
  title: string;
  period_start: string;
  period_end: string;
  expires_at: string;
  opened_at: string | null;
};

/** A doctor's view (SRS 2.3, UC-09): only reviewed reports that patients shared with this account, until they expire or are revoked. */
export async function SharedSection({ account, query }: SectionProps) {
  const { client } = account;
  const { t, dateTime } = await getI18n();
  const [list, settings] = await Promise.all([
    client.rpc("doctor_reports", {}),
    client.from("settings").select("timezone").single(),
  ]);
  const tz = settings.data?.timezone ?? "Asia/Karachi";
  const rows = (list.data ?? []) as SharedRow[];
  const chosen = rows.find((r) => r.report_id === query.report);
  // Opening is audited in the database and visible to the patient as "opened".
  const opened = chosen
    ? await client.rpc("doctor_report", { p_report: chosen.report_id })
    : null;
  const report = opened?.data as
    (Report & { patient_name: string; expires_at: string }) | null | undefined;
  return (
    <>
      <PageHeading title={t("shared.title")} description={t("shared.intro")} />
      <div className="detail-grid">
        <div className="stack">
          {report ? (
            <>
              <p className="notice">
                {t("shared.for", {
                  name: report.patient_name,
                  time: dateTime(report.expires_at, tz),
                })}
              </p>
              <ReportView report={report} />
            </>
          ) : (
            <Panel>
              <Empty
                kind="reports"
                title={t("shared.emptyTitle")}
                description={
                  rows.length ? t("shared.pick") : t("shared.emptyText")
                }
              />
            </Panel>
          )}
        </div>
        <div className="stack">
          <Panel title={t("shared.list")}>
            <div className="report-list">
              {rows.map((r) => (
                <Link
                  href={"/dashboard/shared?report=" + r.report_id}
                  key={r.share_id}
                >
                  {r.patient_name} · {r.title}
                  <small>
                    {dateLabel(r.period_start)} — {dateLabel(r.period_end)} ·{" "}
                    {t("shared.until", { time: dateTime(r.expires_at, tz) })}
                  </small>
                  {!r.opened_at && (
                    <Badge status="New" label={t("shared.new")} />
                  )}
                </Link>
              ))}
              {!rows.length && (
                <p className="muted text-xs">{t("shared.none")}</p>
              )}
            </div>
          </Panel>
          <Panel title={t("shared.rulesTitle")}>
            <p className="muted">{t("shared.rules")}</p>
          </Panel>
        </div>
      </div>
    </>
  );
}
