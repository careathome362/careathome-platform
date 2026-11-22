import type { I18n } from "./translate";
import type { GenderPreference } from "@/modules/bookings/gender";

/** "Female nurse", "Male physiotherapist", or the profession alone when the gender is not recorded. */
export function professionalText(t: I18n["t"], gender: string | null | undefined, profession: string): string {
  const physio = profession === "physiotherapist";
  if (gender === "Female") return t(physio ? "pro.femalePhysio" : "pro.femaleNurse");
  if (gender === "Male") return t(physio ? "pro.malePhysio" : "pro.maleNurse");
  return t(physio ? "pro.physio" : "pro.nurse");
}

/** The badge patients see on a fully checked professional. */
export function checkedBadgeText(t: I18n["t"], profession: string): string {
  return t(profession === "physiotherapist" ? "pro.checkedPhysio" : "pro.checkedNurse");
}

export function genderOptions(t: I18n["t"]): { value: GenderPreference; label: string }[] {
  return [
    { value: "", label: t("gender.none") },
    { value: "Female", label: t("gender.female") },
    { value: "Male", label: t("gender.male") },
  ];
}
