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
    ? ["cnic_front", "cnic_back", "police_certificate", "degree", "ahpc_certificate"]
    : ["cnic_front", "cnic_back", "police_certificate", "pnmc_licence"];
}

/** Which date an upload asks for. */
export type DateRule = "expiry" | "expiry-or-lifetime" | "issued" | "none" | "optional-expiry";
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

/** The badge patients see on a fully checked professional. */
export function checkedBadge(profession: string): string {
  return profession === "physiotherapist"
    ? "ID, police certificate, degree and AHPC registration checked"
    : "ID, police certificate and PNMC licence checked";
}
