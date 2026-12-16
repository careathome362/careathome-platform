import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PageHeading, Panel, Empty, ActionForm } from "@/components/care-ui";
import { RecordView } from "@/components/record-view";
import { getI18n } from "@/i18n/server";
import type { RecordEntry } from "../types";
import type { SectionProps } from "./types";

export async function RecordsSection({ account }: SectionProps) {
  const { client, profile } = account;
  const { t, shortDate } = await getI18n();
  const patient = profile.role === "patient";
  const { data: config } = await client.from("settings").select("*").single();
  const tz = config?.timezone ?? "Asia/Karachi";

  const [r, a] = await Promise.all([
    client
      .from("session_records")
      .select("*")
      .order("visit_at", { ascending: false }),
    client.from("record_amendments").select("*").order("created_at"),
  ]);
  const records = (r.data ?? []) as RecordEntry[];
  const points = records
    .filter((r) => r.mobility_minutes !== null)
    .slice(0, 8)
    .reverse();
  const max = Math.max(...points.map((r) => r.mobility_minutes ?? 0), 1);
  return (
    <>
      <PageHeading
        title={t("records.title")}
        description={t("records.intro")}
        action={
          <Link className="primary-link" href="/dashboard/reports">
            {t("records.createReport")} <ArrowUpRight size={16} />
          </Link>
        }
      />
      {patient && points.length > 0 && (
        <Panel
          title={t("records.mobility")}
          description={t("records.mobilityText")}
          className="mb-6"
        >
          <div
            className="chart-bars"
            role="img"
            aria-label={points
              .map((r) =>
                t("records.chartItem", {
                  date: shortDate(r.visit_at, tz),
                  minutes: r.mobility_minutes ?? 0,
                }),
              )
              .join("; ")}
          >
            {points.map((r) => (
              <div key={r.id}>
                <span>
                  {t("find.min", { minutes: r.mobility_minutes ?? 0 })}
                </span>
                <i
                  style={{
                    height:
                      Math.max(2, ((r.mobility_minutes ?? 0) / max) * 100) +
                      "%",
                  }}
                />
                <small>{shortDate(r.visit_at, tz)}</small>
              </div>
            ))}
          </div>
        </Panel>
      )}
      <Panel title={t("records.timeline")}>
        {records.length ? (
          records.map((r) => (
            <div key={r.id}>
              <RecordView
                record={{
                  ...r,
                  amendments: a.data?.filter((x) => x.record_id === r.id) as
                    import("../types").Amendment[] | undefined,
                }}
                timezone={tz}
              />
              {profile.role === "provider" && (
                <details className="mb-8">
                  <summary>{t("records.amend")}</summary>
                  <ActionForm
                    op="amend"
                    fields={{ p_record: r.id }}
                    label={t("records.saveAmend")}
                  >
                    <label>
                      {t("records.amendText")}
                      <textarea
                        name="p_content"
                        minLength={3}
                        maxLength={10000}
                        required
                      />
                    </label>
                    <label>
                      {t("records.amendReason")}
                      <input
                        name="p_reason"
                        minLength={3}
                        maxLength={500}
                        required
                      />
                    </label>
                    <small>{t("records.amendNote")}</small>
                  </ActionForm>
                </details>
              )}
            </div>
          ))
        ) : (
          <Empty
            kind="records"
            title={t("records.emptyTitle")}
            description={t("records.emptyText")}
            href="/dashboard/bookings"
            label={t("common.viewVisits")}
          />
        )}
      </Panel>
    </>
  );
}
