import { Clock3, MapPin, UserRound } from "lucide-react";
import { ActionForm, Badge } from "@/components/care-ui";
import { dateTime } from "@/lib/format";
import { money } from "@/lib/utils";
import { declineReasons } from "@/modules/bookings/decline";
import type { ProviderRequest } from "@/modules/care/types";

/** The agreed decline reasons plus an optional note (required for Other). */
export function DeclineReasonFields() {
  return (
    <>
      <label>
        Reason
        <select name="reason_choice" required defaultValue="">
          <option value="" disabled>
            Choose a reason
          </option>
          {declineReasons.map((reason) => (
            <option key={reason}>{reason}</option>
          ))}
        </select>
      </label>
      <label>
        Note for the care team (required for Other)
        <input name="reason_note" maxLength={400} />
      </label>
    </>
  );
}

/** An open request as the chosen professional sees it: enough to decide, without the street address. */
export function ProviderRequestCard({
  request,
  timezone,
  back,
}: {
  request: ProviderRequest;
  timezone: string;
  back: string;
}) {
  return (
    <article className="security-item request-card">
      <div className="security-row">
        <h3>{request.service_name}</h3>
        <Badge status="Requested" label="Pending" />
      </div>
      <p className="muted text-xs">
        {request.duration_minutes} minutes ·{" "}
        {money(request.price_minor, request.currency)}
      </p>
      <div className="visit-meta">
        <span>
          <Clock3 size={14} />
          {dateTime(request.starts_at, timezone)}
        </span>
        <span>
          <MapPin size={14} />
          {request.area}
        </span>
        <span>
          <UserRound size={14} />
          Patient: {request.patient_label}
        </span>
      </div>
      <p className="notice">
        Respond by {dateTime(request.respond_by, timezone)}. The visit address
        appears once you accept.
      </p>
      <div className="request-actions">
        <ActionForm
          op="accept"
          fields={{ p_booking: request.id }}
          back={back}
          label="Accept visit"
        />
        <details>
          <summary>Decline…</summary>
          <ActionForm
            op="decline"
            fields={{ p_booking: request.id }}
            back={back}
            label="Decline request"
            variant="outline"
          >
            <DeclineReasonFields />
          </ActionForm>
        </details>
      </div>
    </article>
  );
}
