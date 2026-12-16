/** The documents each profession provides before approval (owner-approved checklist). */
export type DocumentKind =
  | "cnic_front"
  | "cnic_back"
  | "police_certificate"
  | "pnmc_licence"
  | "degree"
  | "ahpc_certificate"
  | "other";

export const documentKinds: DocumentKind[] = [
  "cnic_front",
  "cnic_back",
  "police_certificate",
  "pnmc_licence",
  "degree",
  "ahpc_certificate",
  "other",
];

export const kindLabels: Record<DocumentKind, string> = {
  cnic_front: "CNIC (front)",
  cnic_back: "CNIC (back)",
  police_certificate: "Police character certificate",
  pnmc_licence: "PNMC licence",
  degree: "Degree",
  ahpc_certificate: "AHPC registration certificate",
  other: "Other supporting document",
};

export function requiredKinds(profession: string): DocumentKind[] {
  return profession === "physiotherapist"
    ? [
        "cnic_front",
        "cnic_back",
        "police_certificate",
        "degree",
        "ahpc_certificate",
      ]
    : ["cnic_front", "cnic_back", "police_certificate", "pnmc_licence"];
}

/** Which date an upload asks for. */
export type DateRule =
  "expiry" | "expiry-or-lifetime" | "issued" | "none" | "optional-expiry";
export function dateRule(kind: DocumentKind): DateRule {
  switch (kind) {
    case "pnmc_licence":
      return "expiry";
    case "cnic_front":
    case "cnic_back":
      return "expiry-or-lifetime";
    case "police_certificate":
      return "issued";
    case "degree":
      return "none";
    default:
      return "optional-expiry";
  }
}

export type ChecklistStatus =
  | "Missing"
  | "Waiting for review"
  | "Accepted"
  | "Needs a new copy"
  | "Expiring soon"
  | "Expired";

export type Council = "PNMC" | "AHPC";
export function councilFor(profession: string): Council {
  return profession === "physiotherapist" ? "AHPC" : "PNMC";
}

/** Public registers administrators can check numbers against. AHPC: none until the owner confirms the official page. */
export const registerLinks: Record<Council, string | null> = {
  PNMC: "https://online.pnmc.gov.pk/",
  AHPC: null,
};

/** "12345-1234567-1" from 13 digits typed with or without dashes or spaces; null otherwise. */
export function formatCnic(input: string): string | null {
  if (!/^[0-9 -]+$/.test(input)) return null;
  const digits = input.replace(/[^0-9]/g, "");
  return digits.length === 13
    ? `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`
    : null;
}

/**
 * A database date as YYYY-MM-DD. `pg` returns `date` columns as Dates at local midnight, so the local
 * calendar fields are the stored date; strings (tests, JSON) are passed through.
 */
export function isoDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime()))
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)
    ? value.slice(0, 10)
    : null;
}

/** "22 Nov 2026" for a database date; null when there is none. */
export function dateLabel(value: unknown): string | null {
  const iso = isoDate(value);
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]} ${y}`;
}

/** Card summary for the administrators' list: required items accepted and current, and copies waiting. */
export function checklistSummary(
  profession: string,
  documents: { kind: string; review_status: string; expires_on: unknown }[],
  today: string,
): { accepted: number; required: number; waiting: number } {
  const required = requiredKinds(profession);
  const accepted = required.filter((kind) =>
    documents.some((d) => {
      const expiry = isoDate(d.expires_on);
      return (
        d.kind === kind &&
        d.review_status === "Accepted" &&
        (!expiry || expiry >= today)
      );
    }),
  ).length;
  return {
    accepted,
    required: required.length,
    waiting: documents.filter((d) => d.review_status === "Waiting").length,
  };
}

/** The badge patients see on a fully checked professional. */
export function checkedBadge(profession: string): string {
  return profession === "physiotherapist"
    ? "ID, police certificate, degree and AHPC registration checked"
    : "ID, police certificate and PNMC licence checked";
}
