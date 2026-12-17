import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import {
  ConfirmAction,
  PageHeading,
  Panel,
  Empty,
  Badge,
  ActionForm,
} from "@/components/care-ui";
import { ReportView } from "@/components/report-view";
import { ShareForm } from "@/components/share-form";
import { getI18n } from "@/i18n/server";
import { dateLabel } from "@/modules/verification/checklist";
import type { Report } from "../types";
import type { SectionProps } from "./types";

export async function ReportsSection({ account, query }: SectionProps) {
  const { client, profile } = account;
  const { t, dateTime } = await getI18n();
  const patient = profile.role === "patient";
  const { data: config } = await client.from("settings").select("*").single();
  const tz = config?.timezone ?? "Asia/Karachi";

  const [r, s, a, records, d] = await Promise.all([
    client
      .from("reports")
      .select("*")
      .order("created_at", { ascending: false }),
    client
      .from("report_shares")
      .select("id,report_id,expires_at,revoked_at,created_at"),
    client.from("report_access").select("id,share_id,accessed_at"),
    client.from("session_records").select("patient_id,booking_id"),
    client
      .from("report_doctor_shares")
      .select("id,report_id,expires_at,revoked_at,opened_at,created_at"),
  ]);
  const reports = (r.data ?? []) as Report[];
  const selected = reports.find((r) => r.id === query.report) ?? reports[0];
  const patients = [
    ...new Set((records.data ?? []).map((r) => r.patient_id as string)),
  ];
  return (
    <>
      <PageHeading
        title={t("reports.title")}
        description={t("reports.intro")}
      />
      <div className="detail-grid">
        <div className="stack">
          {selected ? (
            <>
              <div className="toolbar">
                <Badge status={selected.reviewed_at ? "Reviewed" : "Draft"} />
                {selected.reviewed_at ? (
                  <a
                    className="primary-link"
                    href={"/api/reports/" + selected.id + "/pdf"}
                  >
                    {t("reports.download")} <ArrowUpRight size={16} />
                  </a>
                ) : (
                  <ActionForm
                    op="report_review"
                    fields={{ p_report: selected.id }}
                    label={t("reports.reviewed")}
                  />
                )}
              </div>
              <ReportView report={selected} />
              {patient && selected.reviewed_at && (
                <Panel title={t("reports.share")}>
                  <ShareForm report={selected.id} />
                  <div className="stack mt-6">
                    {s.data
                      ?.filter((x) => x.report_id === selected.id)
                      .map((x) => (
                        <div key={x.id} className="surface">
                          <Badge
                            status={
                              x.revoked_at
                                ? "Revoked"
                                : new Date(x.expires_at) < new Date()
                                  ? "Expired"
                                  : "Active"
                            }
                          />
                          <p className="muted text-xs mt-3">
                            {t("reports.expires", {
                              time: dateTime(x.expires_at, tz),
                              count:
                                a.data?.filter((log) => log.share_id === x.id)
                                  .length ?? 0,
                            })}
                          </p>
                          {!x.revoked_at && (
                            <ConfirmAction
                              summary={t("reports.revoke")}
                              warning={t("reports.revokeWarning")}
                              op="revoke"
                              fields={{ p_share: x.id }}
                              label={t("reports.revokeYes")}
                              variant="outline"
                            />
                          )}
                        </div>
                      ))}
                  </div>
                </Panel>
              )}
              {patient && selected.reviewed_at && (
                <Panel
                  id="doctor"
                  title={t("reports.doctorTitle")}
                  description={t("reports.doctorIntro")}
                >
                  <ActionForm
                    op="share_doctor"
                    fields={{ p_report: selected.id }}
                    label={t("reports.doctorShare")}
                  >
                    <div className="form-row">
                      <label>
                        {t("reports.doctorEmail")}
                        <input
                          name="p_email"
                          type="email"
                          maxLength={254}
                          autoComplete="off"
                          required
                        />
                      </label>
                      <label>
                        {t("reports.doctorDays")}
                        <select name="p_days" defaultValue="7">
                          {[1, 3, 7, 14, 30].map((n) => (
                            <option key={n} value={n}>
                              {t("reports.doctorDaysValue", { count: n })}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </ActionForm>
                  <div className="stack mt-6">
                    {d.data
                      ?.filter((x) => x.report_id === selected.id)
                      .map((x) => (
                        <div key={x.id} className="surface">
                          <Badge
                            status={
                              x.revoked_at
                                ? "Revoked"
                                : new Date(x.expires_at) < new Date()
                                  ? "Expired"
                                  : "Active"
                            }
                          />
                          <p className="muted text-xs mt-3">
                            {t("reports.doctorStatus", {
                              time: dateTime(x.expires_at, tz),
                              opened: x.opened_at
                                ? dateTime(x.opened_at, tz)
                                : t("reports.doctorNotOpened"),
                            })}
                          </p>
                          {!x.revoked_at && (
                            <ConfirmAction
                              summary={t("reports.revoke")}
                              warning={t("reports.doctorRevokeWarning")}
                              op="revoke_doctor_share"
                              fields={{ p_share: x.id }}
                              label={t("reports.revokeYes")}
                              variant="outline"
                            />
                          )}
                        </div>
                      ))}
                  </div>
                </Panel>
              )}
            </>
          ) : (
            <Panel>
              <Empty
                kind="reports"
                title={t("reports.emptyTitle")}
                description={t("reports.emptyText")}
              />
            </Panel>
          )}
        </div>
        <div className="stack">
          <Panel title={t("reports.create")}>
            <ActionForm
              op="report"
              fields={patient ? { p_patient: profile.id } : {}}
              label={t("reports.generate")}
            >
              {!patient && (
                <label>
                  {t("reports.patient")}
                  <select name="p_patient" required>
                    {patients.map((id) => (
                      <option key={id} value={id}>
                        {t("reports.patientId", { id: id.slice(0, 8) })}
                      </option>
                    ))}
                  </select>
                  <small>{t("reports.ownOnly")}</small>
                </label>
              )}
              <label>
                {t("reports.from")}
                <input name="p_from" type="date" required />
              </label>
              <label>
                {t("reports.through")}
                <input name="p_to" type="date" required />
              </label>
              <small>{t("reports.limit")}</small>
            </ActionForm>
          </Panel>
          <Panel title={t("reports.saved")}>
            <div className="report-list">
              {reports.map((r) => (
                <Link href={"/dashboard/reports?report=" + r.id} key={r.id}>
                  {r.title}
                  <small>
                    {dateLabel(r.period_start)} — {dateLabel(r.period_end)}
                  </small>
                </Link>
              ))}
              {!reports.length && (
                <p className="muted text-xs">{t("reports.none")}</p>
              )}
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
