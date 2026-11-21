import { Clock3, Wallet } from "lucide-react";
import { dateTime } from "@/lib/format";
import { money } from "@/lib/utils";
import {
  courseStatusTone,
  progressPercent,
  weekdayLabel,
} from "@/modules/courses/display";
import type { CourseOverview } from "@/modules/care/types";

/** A care course's derived progress: planned, completed, remaining and status (SRS FR-030, FR-032). */
export function CourseProgress({
  course,
  timezone,
}: {
  course: CourseOverview;
  timezone: string;
}) {
  const percent = progressPercent(course.completed, course.planned);
  const waiting = course.needs_new_professional;
  return (
    <div className="course-progress">
      <div className="security-row">
        <h3>{course.service_name}</h3>
        <span className={"status-badge " + courseStatusTone(course.status)}>
          <i />
          {course.status}
        </span>
      </div>
      <p className="muted text-xs">
        {course.provider_name ?? "Professional to be confirmed"} ·{" "}
        {weekdayLabel(course.weekdays)} · from{" "}
        {dateTime(course.first_start, timezone)}
      </p>
      <div
        className="progress-track"
        role="progressbar"
        aria-label="Visits completed"
        aria-valuemin={0}
        aria-valuemax={course.planned}
        aria-valuenow={course.completed}
      >
        <span style={{ width: `${percent}%` }} />
      </div>
      <p className="text-sm">
        <strong>
          {course.completed} of {course.planned} done
        </strong>{" "}
        · {course.remaining} left
        {course.cancelled ? ` · ${course.cancelled} cancelled` : ""}
      </p>
      {waiting > 0 && course.status === "In Progress" && (
        <p className="notice">
          {waiting === 1
            ? "1 visit needs a new professional."
            : `${waiting} visits need a new professional.`}{" "}
          The care team is arranging this.
        </p>
      )}
      <div className="visit-meta">
        {course.next_visit && (
          <span>
            <Clock3 size={14} />
            Next visit {dateTime(course.next_visit, timezone)}
          </span>
        )}
        <span>
          <Wallet size={14} />
          {money(course.total_price_minor, course.currency ?? "PKR")} in total
        </span>
      </div>
    </div>
  );
}
