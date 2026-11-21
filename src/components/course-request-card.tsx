import { MapPin, UserRound } from "lucide-react";
import { ActionForm, Badge } from "@/components/care-ui";
import { DeclineReasonFields } from "@/components/provider-request-card";
import { dateTime } from "@/lib/format";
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
  const first = requests[0];
  if (!first) return null;
  const total = requests.reduce((sum, r) => sum + r.price_minor, 0);
  return (
    <article className="security-item request-card">
      <div className="security-row">
        <h3>{first.service_name} · Care course</h3>
        <Badge status="Requested" label="Pending" />
      </div>
      <p className="muted text-xs">
        {requests.length} visits · {first.duration_minutes} minutes each ·{" "}
        {money(total, first.currency)} in total
      </p>
      <div className="visit-meta">
        <span>
          <MapPin size={14} />
          {first.area}
        </span>
        <span>
          <UserRound size={14} />
          Patient: {first.patient_label}
        </span>
      </div>
      <ul className="course-dates">
        {requests.map((r) => (
          <li key={r.id}>{dateTime(r.starts_at, timezone)}</li>
        ))}
      </ul>
      <p className="notice">
        Respond by {dateTime(first.respond_by, timezone)}. Accepting confirms
        every visit; the address appears once you accept.
      </p>
      <div className="request-actions">
        <ActionForm
          op="accept_course"
          fields={{ p_course: courseId }}
          back={back}
          label="Accept course"
        />
        <details>
          <summary>Decline…</summary>
          <ActionForm
            op="decline_course"
            fields={{ p_course: courseId }}
            back={back}
            label="Decline course"
            variant="outline"
          >
            <DeclineReasonFields />
          </ActionForm>
        </details>
      </div>
    </article>
  );
}
