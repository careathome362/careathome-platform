"use client";
import { useI18n } from "@/i18n/client";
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
  const { t, dateTime } = useI18n();
  const late = role === "admin" && lateMinutes !== null;
  if (!checks.length && !late) return null;
  const verb = (c: VisitCheck) =>
    t(c.kind === "start" ? "checks.started" : "checks.finished", {
      time: dateTime(c.checked_at, timezone),
    });
  if (role === "patient")
    return (
      <Panel title={t("checks.patientTitle")}>
        <ul className="stack">
          {checks.map((c) => (
            <li key={c.kind}>
              {t(
                c.kind === "start" ? "checks.checkedIn" : "checks.finishedAt",
                {
                  name: professional,
                  time: dateTime(c.checked_at, timezone),
                },
              )}
            </li>
          ))}
        </ul>
      </Panel>
    );
  return (
    <Panel title={t("checks.title")}>
      {late && (
        <p className="notice error" role="status">
          {t("checks.late", { minutes: lateMinutes })}
        </p>
      )}
      <ul className="stack">
        {checks.map((c) => (
          <li key={c.kind} className="security-item">
            <div className="security-row">
              <strong>{verb(c)}</strong>
              {flagLabel(c.flag) && (
                <span className="status-badge danger">
                  {t(c.flag === "far" ? "checks.far" : "checks.noLocation")}
                </span>
              )}
            </div>
            <p className="muted text-xs">
              {c.lat === null || c.lng === null
                ? t("checks.noPosition")
                : c.distance_m === null
                  ? t("checks.noPin")
                  : t("checks.distance", {
                      distance: distanceLabel(c.distance_m),
                    })}
              {c.accuracy_m !== null &&
                t("checks.accuracy", { distance: distanceLabel(c.accuracy_m) })}
              {role === "admin" && c.lat !== null && c.lng !== null && (
                <>
                  {" · "}
                  <a
                    className="text-link"
                    href={mapLink(c.lat, c.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("checks.map")}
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
