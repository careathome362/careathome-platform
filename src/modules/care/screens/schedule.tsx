import {
  ConfirmAction,
  PageHeading,
  Panel,
  ActionForm,
  Empty,
} from "@/components/care-ui";
import { localInput } from "@/lib/format";
import { getI18n } from "@/i18n/server";
import type { SectionProps } from "./types";

export async function ScheduleSection({ account }: SectionProps) {
  const { client, profile } = account;
  const { t, dateTime } = await getI18n(profile.role);
  const { data: config } = await client.from("settings").select("*").single();
  const tz = config?.timezone ?? "Asia/Karachi";

  const [a, off, p] = await Promise.all([
    client
      .from("availability")
      .select("*")
      .eq("provider_id", profile.id)
      .order("starts_at"),
    client
      .from("time_off")
      .select("*")
      .eq("provider_id", profile.id)
      .order("starts_at"),
    client
      .from("provider_profiles")
      .select("verification")
      .eq("id", profile.id)
      .single(),
  ]);
  return (
    <>
      <PageHeading
        title={t("sched.title")}
        description={
                    t("sched.intro", { timezone: "" }) +
          tz
        }
      />
      {p.data?.verification !== "Verified" && (
        <p className="notice">
          {t("sched.notVerified")}
        </p>
      )}
      <div className="grid-2">
        <div className="stack">
          <Panel title={t("sched.add")}>
            <ActionForm
              op="availability"
              fields={{ p_id: "", p_delete: "false" }}
              label={t("sched.addButton")}
            >
              <div className="form-row">
                <label>
                  {t("sched.from")}
                  <input name="p_start" type="datetime-local" required />
                </label>
                <label>
                  {t("sched.until")}
                  <input name="p_end" type="datetime-local" required />
                </label>
              </div>
              <small>
                {t("sched.overlap")}
              </small>
            </ActionForm>
          </Panel>
          <Panel title={t("sched.windows")}>
            {a.data?.length ? (
              a.data.map((x) => (
                <div className="activity-item" key={x.id}>
                  <div className="flex-1">
                    <strong>{dateTime(x.starts_at, tz)}</strong>
                    <p>{t("sched.untilTime", { time: dateTime(x.ends_at, tz) })}</p>
                    <details className="mt-3">
                      <summary>{t("sched.edit")}</summary>
                      <ActionForm
                        op="availability"
                        fields={{ p_id: x.id, p_delete: "false" }}
                        label={t("sched.update")}
                      >
                        <label>
                          {t("sched.from")}
                          <input
                            name="p_start"
                            type="datetime-local"
                            defaultValue={localInput(x.starts_at, tz)}
                            required
                          />
                        </label>
                        <label>
                          {t("sched.until")}
                          <input
                            name="p_end"
                            type="datetime-local"
                            defaultValue={localInput(x.ends_at, tz)}
                            required
                          />
                        </label>
                      </ActionForm>
                    </details>
                  </div>
                  <ConfirmAction
                    summary={t("sched.remove")}
                    warning={t("sched.removeWarning")}
                    op="availability"
                    fields={{
                      p_id: x.id,
                      p_start: x.starts_at,
                      p_end: x.ends_at,
                      p_delete: "true",
                    }}
                    label={t("sched.removeYes")}
                    variant="outline"
                  />
                </div>
              ))
            ) : (
              <Empty
                title={t("sched.emptyTitle")}
                description={t("sched.emptyText")}
              />
            )}
          </Panel>
        </div>
        <div className="stack">
          <Panel title={t("sched.timeOff")}>
            <ActionForm
              op="timeoff"
              fields={{ p_id: "", p_delete: "false" }}
              label={t("sched.saveTimeOff")}
            >
              <div className="form-row">
                <label>
                  {t("sched.from")}
                  <input name="p_start" type="datetime-local" required />
                </label>
                <label>
                  {t("sched.until")}
                  <input name="p_end" type="datetime-local" required />
                </label>
              </div>
                              <label>
                {t("common.reason")}
                <input name="p_reason" maxLength={500} />
              </label>
              <small>
                {t("sched.reassignFirst")}
              </small>
            </ActionForm>
          </Panel>
          <Panel title={t("sched.protected")}>
            {off.data?.length ? (
              off.data.map((x) => (
                <div className="activity-item" key={x.id}>
                  <div className="flex-1">
                    <strong>{dateTime(x.starts_at, tz)}</strong>
                    <p>
                                            {t("sched.timeOffEntry", { time: dateTime(x.ends_at, tz), reason: x.reason })}
                    </p>
                  </div>
                  <ConfirmAction
                    summary={t("sched.remove")}
                    warning={t("sched.timeOffWarning")}
                    op="timeoff"
                    fields={{
                      p_id: x.id,
                      p_start: x.starts_at,
                      p_end: x.ends_at,
                      p_reason: x.reason ?? "",
                      p_delete: "true",
                    }}
                    label={t("sched.timeOffYes")}
                    variant="outline"
                  />
                </div>
              ))
            ) : (
              <p className="muted text-xs">{t("sched.noTimeOff")}</p>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
