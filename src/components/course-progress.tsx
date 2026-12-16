"use client";
import { Clock3, Wallet } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { weekdayText } from "@/i18n/labels";
import { money } from "@/lib/utils";
import { courseStatusTone, progressPercent } from "@/modules/courses/display";
import type { CourseOverview } from "@/modules/care/types";

/** A care course's derived progress: planned, completed, remaining and status (SRS FR-030, FR-032). */
export function CourseProgress({
  course,
  timezone,
}: {
  course: CourseOverview;
  timezone: string;
}) {
  const { t, status, dateTime } = useI18n();
  const percent = progressPercent(course.completed, course.planned);
  const waiting = course.needs_new_professional;
  return (
    <div className="course-progress">
      <div className="security-row">
        <h3>{course.service_name}</h3>
        <span className={"status-badge " + courseStatusTone(course.status)}>
          <i />
          {status(course.status)}
        </span>
      </div>
      <p className="muted text-xs">
        {course.provider_name ?? t("progress.tbc")} ·{" "}
        {weekdayText(t, course.weekdays)} ·{" "}
        {t("progress.from", { time: dateTime(course.first_start, timezone) })}
      </p>
      <div
        className="progress-track"
        role="progressbar"
        aria-label={t("progress.completedLabel")}
        aria-valuemin={0}
        aria-valuemax={course.planned}
        aria-valuenow={course.completed}
      >
        <span style={{ width: `${percent}%` }} />
      </div>
      <p className="text-sm">
        <strong>
          {t("progress.done", {
            completed: course.completed,
            planned: course.planned,
          })}
        </strong>{" "}
        {t("progress.left", { remaining: course.remaining })}
        {course.cancelled
          ? t("progress.cancelled", { cancelled: course.cancelled })
          : ""}
      </p>
      {waiting > 0 && course.status === "In Progress" && (
        <p className="notice">
          {waiting === 1
            ? t("progress.oneWaiting")
            : t("progress.manyWaiting", { count: waiting })}{" "}
          {t("progress.arranging")}
        </p>
      )}
      <div className="visit-meta">
        {course.next_visit && (
          <span>
            <Clock3 size={14} />
            {t("progress.next", {
              time: dateTime(course.next_visit, timezone),
            })}
          </span>
        )}
        <span>
          <Wallet size={14} />
          {t("progress.total", {
            amount: money(course.total_price_minor, course.currency ?? "PKR"),
          })}
        </span>
      </div>
    </div>
  );
}
