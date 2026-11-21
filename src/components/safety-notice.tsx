import { ShieldAlert } from "lucide-react";

/** SRS NFR-006 – NFR-008: what CareAtHome is and is not, and what to do in an emergency. */
export function SafetyNotice({ compact = false }: { compact?: boolean }) {
  return (
    <aside className="notice safety-notice" aria-label="Safety notice">
      <ShieldAlert size={16} className="inline mr-2" aria-hidden="true" />
      <strong>
        CareAtHome is a booking and connection platform, not a medical or
        emergency service.
      </strong>{" "}
      {!compact &&
        "It does not diagnose, prescribe or guarantee results, and ratings describe patients' experiences rather than medical quality. "}
      In an emergency, call Rescue 1122 or go to the nearest hospital.
    </aside>
  );
}
