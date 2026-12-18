import { featureOn } from "@/lib/brand";
import Link from "next/link";
import { ArrowUpRight, HeartPulse } from "lucide-react";
import { PageHeading, Panel, Empty, Avatar } from "@/components/care-ui";
import { FeelingPicker } from "@/components/feeling-picker";
import { FeelingChart } from "@/components/feeling-chart";
import { ProgressRing } from "@/components/progress-ring";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/submit-button";
import { getI18n } from "@/i18n/server";
import { localInputValue } from "@/modules/care/profile-format";
import {
  clearWellbeing,
  setWellbeingSharing,
} from "@/modules/progress/actions";
import {
  dailySeries,
  toCheckins,
  weekAverage,
  weekChange,
} from "@/modules/progress/wellbeing";
import type { CourseOverview, RecordEntry } from "../types";
import type { SectionProps } from "./types";

/** The patient's progress: today's check-in, how they have felt, course rings and recent visit notes. */
export async function ProgressSection({ account }: SectionProps) {
  const { client } = account;
  const { t, shortDate } = await getI18n();
  const [config, mine, sharing, courseRows, recordRows] = await Promise.all([
    client.from("settings").select("timezone").single(),
    client.rpc("my_wellbeing", { p_days: 60 }),
    client.rpc("my_wellbeing_sharing", {}),
    client.rpc("course_overview", {}),
    client
      .from("session_records")
      .select("*")
      .order("visit_at", { ascending: false })
      .limit(3),
  ]);
  const tz = config.data?.timezone ?? "Asia/Karachi";
  const today = localInputValue(new Date(), tz).slice(0, 10);
  const checkins = toCheckins(mine.data);
  const todays = checkins.find((c) => c.day === today) ?? null;
  const series = dailySeries(checkins, today, 14);
  const week = weekAverage(checkins, today);
  const change = weekChange(checkins, today);
  const shared = (sharing.data as unknown) === true;
  const courses = (
    Array.isArray(courseRows.data) ? courseRows.data : []
  ) as CourseOverview[];
  const active = courses.filter((c) =>
    ["Not Started", "In Progress", "Completed"].includes(c.status),
  );
  const records = (recordRows.data ?? []) as RecordEntry[];
  const feeling = (score: number) => t(`feel.${score}` as "feel.1");
  const dayShort = (day: string) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "UTC",
      day: "numeric",
      month: "short",
    }).format(new Date(day + "T12:00:00Z"));
  const filled = series.filter((p) => p.score !== null);

  return (
    <>
      <PageHeading
        title={t("progress.title")}
        description={t("progress.intro")}
      />
      {featureOn("wellbeing") && (
        <div className="progress-grid">
          <Panel className="feeling-panel" title={t("feel.title")}>
            {todays ? (
              <p className="feeling-today">
                {t("feel.saved", { feeling: feeling(todays.score) })}
              </p>
            ) : (
              <p className="muted">{t("feel.hint")}</p>
            )}
            <FeelingPicker today={todays?.score ?? null} note={todays?.note} />
            <p className="feeling-unwell">
              <HeartPulse size={14} aria-hidden /> {t("feel.unwell")}
            </p>
          </Panel>

          <Panel title={t("feel.trend")} description={t("feel.trendText")}>
            {filled.length >= 2 ? (
              <>
                <div className="feeling-summary">
                  <div>
                    <small>{t("feel.thisWeek")}</small>
                    <strong>
                      {week.average !== null
                        ? feeling(Math.round(week.average))
                        : "—"}
                    </strong>
                    <span className="muted">
                      {t("feel.average", { count: week.count })}
                    </span>
                  </div>
                  {change !== null && (
                    <span
                      className={
                        "trend-chip " +
                        (change > 0 ? "up" : change < 0 ? "down" : "flat")
                      }
                    >
                      {(change > 0 ? "+" : "") + change + "% "}
                      {t("trend.vsLastWeek")}
                    </span>
                  )}
                </div>
                <FeelingChart
                  series={series}
                  dayLabel={dayShort}
                  label={t("feel.chartLabel", {
                    items: filled
                      .map((p) => dayShort(p.day) + " " + feeling(p.score!))
                      .join(", "),
                  })}
                />
              </>
            ) : (
              <Empty
                kind="chart"
                title={t("feel.trend")}
                description={t("feel.trendEmpty")}
              />
            )}
          </Panel>
        </div>
      )}

      {featureOn("courses") && (
        <Panel title={t("progress.courses")} className="mt-6">
          {active.length ? (
            <div className="ring-list">
              {active.map((c) => (
                <Link
                  key={c.id}
                  href={"/dashboard/courses/" + c.id}
                  className="ring-card"
                >
                  <ProgressRing
                    done={c.completed}
                    total={c.planned}
                    label={t("progress.ring", {
                      completed: c.completed,
                      planned: c.planned,
                    })}
                  />
                  <span>
                    <strong>{c.service_name}</strong>
                    <small>{c.provider_name ?? t("progress.tbc")}</small>
                    <small>
                      {t("progress.left", { remaining: c.remaining }).replace(
                        /^·\s*/,
                        "",
                      )}
                    </small>
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <Empty
              kind="courses"
              title={t("progress.noCourses")}
              description={t("courses.intro")}
              href="/dashboard/new"
              label={t("courses.book")}
            />
          )}
        </Panel>
      )}

      <Panel
        title={t("progress.recent")}
        className="mt-6"
        action={
          records.length ? (
            <Link className="text-link" href="/dashboard/records">
              {t("progress.allNotes")} <ArrowUpRight size={14} />
            </Link>
          ) : undefined
        }
      >
        {records.length ? (
          <ul className="note-cards">
            {records.map((r) => (
              <li key={r.id} className="note-card">
                <div className="note-card-head">
                  <Avatar
                    name={r.author_name}
                    userId={r.provider_id}
                    size="small"
                  />
                  <span>
                    <strong>{shortDate(r.visit_at, tz)}</strong>
                    <small>{t("progress.by", { name: r.author_name })}</small>
                  </span>
                </div>
                <p>{r.patient_report || r.observations || r.notes}</p>
              </li>
            ))}
          </ul>
        ) : (
          <Empty
            kind="records"
            title={t("progress.recent")}
            description={t("progress.recentEmpty")}
          />
        )}
      </Panel>

      <Panel
        title={t("feel.sharing")}
        description={t("feel.sharingText")}
        className="mt-6"
      >
        <div className="share-row">
          <p>
            <strong>
              {shared ? t("feel.sharingOn") : t("feel.sharingOff")}
            </strong>
          </p>
          <form action={setWellbeingSharing}>
            <input
              type="hidden"
              name="share"
              value={shared ? "false" : "true"}
            />
            <SubmitButton variant="outline">
              {shared ? t("feel.shareOff") : t("feel.shareOn")}
            </SubmitButton>
          </form>
        </div>
        {checkins.length > 0 && (
          <Sheet
            trigger={t("feel.clear")}
            className="mt-4"
            triggerClassName="text-button danger"
          >
            <p>{t("feel.clearWarning")}</p>
            <form action={clearWellbeing} className="form-stack">
              <SubmitButton variant="outline">
                {t("feel.clearConfirm")}
              </SubmitButton>
            </form>
          </Sheet>
        )}
      </Panel>
    </>
  );
}
