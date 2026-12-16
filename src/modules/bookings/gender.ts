import { z } from "zod";

/** The patient's choice of professional for a visit or care course; "" means no preference. */
export type GenderPreference = "" | "Female" | "Male";

export const genderPreferenceOptions: {
  value: GenderPreference;
  label: string;
}[] = [
  { value: "", label: "No preference" },
  { value: "Female", label: "Female professional" },
  { value: "Male", label: "Male professional" },
];

export const genderPreferenceSchema = z
  .enum(["", "Female", "Male"])
  .default("");

/** The database refuses a professional who does not match the visit's preference with this message. */
export const genderMismatch =
  "This professional does not match the requested gender";

/** "Female nurse", "Male physiotherapist", or the profession alone when the gender is not recorded. */
export function professionalLabel(
  gender: string | null | undefined,
  profession: string,
): string {
  const role = profession === "physiotherapist" ? "physiotherapist" : "nurse";
  return gender === "Female" || gender === "Male"
    ? `${gender} ${role}`
    : role[0].toUpperCase() + role.slice(1);
}

/** How a visit's preference reads in summaries; null when there is none. */
export function preferenceLabel(
  gender: string | null | undefined,
): string | null {
  return gender === "Female" || gender === "Male"
    ? `${gender} professional requested`
    : null;
}
