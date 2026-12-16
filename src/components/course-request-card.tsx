"use client";
import { MapPin, UserRound } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { ActionForm, Badge } from "@/components/care-ui";
import { DeclineReasonFields } from "@/components/provider-request-card";

import { money } from "@/lib/utils";
import type { ProviderRequest } from "@/modules/care/types";

/** A whole care course as the chosen professional sees it before accepting: one decision for every date. */
export function CourseRequestCard({
  courseId,
  requests,
  timezone,
  back,
}: {
  courseId: string;
  requests: ProviderRequest[];
  timezone: string;
  back: string;
}) {
  const { t, dateTime } = useI18n();
  const first = requests[0];
  if (!first) return null;
  const total = requests.reduce((sum, r) => sum + r.price_minor, 0);
  return (
    <article className="security-item request-card">
      <div className="security-row">
        <h3>{t("req.courseTitle", { service: first.service_name })}</h3>
        <Badge status="Requested" label="Pending" />
      </div>
      <p className="muted text-xs">
        {t("req.courseMeta", {
          count: requests.length,
          minutes: first.duration_minutes,
          total: money(total, first.currency),
        })}
      </p>
      <div className="visit-meta">
        <span>
          <MapPin size={14} />
          {first.area}
        </span>
        <span>
          <UserRound size={14} />
          {t("req.patient", { label: first.patient_label })}
        </span>
      </div>
      <ul className="course-dates">
        {requests.map((r) => (
          <li key={r.id}>{dateTime(r.starts_at, timezone)}</li>
        ))}
      </ul>
      <p className="notice">
        {t("req.courseRespond", { time: dateTime(first.respond_by, timezone) })}
      </p>
      <div className="request-actions">
        <ActionForm
          op="accept_course"
          fields={{ p_course: courseId }}
          back={back}
          label={t("req.acceptCourse")}
        />
        <details>
          <summary>{t("req.decline")}</summary>
          <ActionForm
            op="decline_course"
            fields={{ p_course: courseId }}
            back={back}
            label={t("req.declineCourse")}
            variant="outline"
          >
            <DeclineReasonFields />
          </ActionForm>
        </details>
      </div>
    </article>
  );
}
