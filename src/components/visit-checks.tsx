import { dateTime } from "@/lib/format";
import { distanceLabel, flagLabel, mapLink } from "@/modules/safety/location";
import type { VisitCheck } from "@/modules/care/types";
import { Panel } from "./care-ui";

/**
 * Check-in and check-out. Administrators and the professional see distances, flags and positions;
 * the patient sees times only (the database leaves the rest out for them).
 */
export function VisitChecks({
  checks,
  role,
  timezone,
  professional,
  lateMinutes,
}: {
  checks: VisitCheck[];
  role: "patient" | "provider" | "admin";
  timezone: string;
  professional: string;
  lateMinutes: number | null;
}) {
  const late = role === "admin" && lateMinutes !== null;
  if (!checks.length && !late) return null;
  const verb = (c: VisitCheck) => (c.kind === "start" ? "Started" : "Finished");
  if (role === "patient")
    return (
      <Panel title="Arrival and departure">
        <ul className="stack">
          {checks.map((c) => (
            <li key={c.kind}>
              {professional} {c.kind === "start" ? "checked in" : "finished"} at{" "}
              {dateTime(c.checked_at, timezone)}
            </li>
          ))}
        </ul>
      </Panel>
    );
  return (
    <Panel title="Check-in and check-out">
      {late && (
        <p className="notice error" role="status">
          Not started — {lateMinutes} min past the start time.
        </p>
      )}
      <ul className="stack">
        {checks.map((c) => (
          <li key={c.kind} className="security-item">
            <div className="security-row">
              <strong>
                {verb(c)} {dateTime(c.checked_at, timezone)}
              </strong>
              {flagLabel(c.flag) && <span className="status-badge danger">{flagLabel(c.flag)}</span>}
            </div>
            <p className="muted text-xs">
              {c.lat === null || c.lng === null
                ? "No position was shared."
                : c.distance_m === null
                  ? "Position recorded · this visit has no pinned address."
                  : `${distanceLabel(c.distance_m)} from the pinned address`}
              {c.accuracy_m !== null && ` · phone accuracy about ${distanceLabel(c.accuracy_m)}`}
              {role === "admin" && c.lat !== null && c.lng !== null && (
                <>
                  {" · "}
                  <a className="text-link" href={mapLink(c.lat, c.lng)} target="_blank" rel="noopener noreferrer">
                    Open in map
                  </a>
                </>
              )}
            </p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
