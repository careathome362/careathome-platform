"use client";
import type { RecordEntry } from "@/modules/care/types";
import { useI18n } from "@/i18n/client";
export function RecordView({
  record,
  timezone,
}: {
  record: RecordEntry;
  timezone?: string;
}) {
  const { t, dateTime } = useI18n();
  return (
    <article className="record">
      <small>{dateTime(record.visit_at, timezone)}</small>
      <h3>{t("record.with", { name: record.author_name })}</h3>
      <h4>{t("record.observations")}</h4>
      <p>{record.observations}</p>
      {record.patient_report && (
        <>
          <h4>{t("record.patient")}</h4>
          <p>{record.patient_report}</p>
        </>
      )}
      {record.notes && (
        <>
          <h4>{t("record.notes")}</h4>
          <p>{record.notes}</p>
        </>
      )}
      {record.mobility_minutes !== null &&
        record.mobility_minutes !== undefined && (
          <>
            <h4>{t("record.activity")}</h4>
            <p>{t("record.mobility", { minutes: record.mobility_minutes })}</p>
          </>
        )}
      {record.amendments?.map((a) => (
        <div className="amendment" key={a.id}>
          <small>
            {t("record.amendment", {
              name: a.author_name,
              time: dateTime(a.created_at, timezone),
            })}
          </small>
          <p>{a.content}</p>
          <small>{t("record.reason", { reason: a.reason })}</small>
        </div>
      ))}
      <small>
        {t("record.recorded", { time: dateTime(record.created_at, timezone) })}
      </small>
    </article>
  );
}
