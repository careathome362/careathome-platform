import type { I18n } from "./translate";
import type { GenderPreference } from "@/modules/bookings/gender";

/** "Female nurse", "Male physiotherapist", or the profession alone when the gender is not recorded. */
export function professionalText(
  t: I18n["t"],
  gender: string | null | undefined,
  profession: string,
): string {
  const physio = profession === "physiotherapist";
  if (gender === "Female")
    return t(physio ? "pro.femalePhysio" : "pro.femaleNurse");
  if (gender === "Male") return t(physio ? "pro.malePhysio" : "pro.maleNurse");
  return t(physio ? "pro.physio" : "pro.nurse");
}

/** The badge patients see on a fully checked professional. */
export function checkedBadgeText(t: I18n["t"], profession: string): string {
  return t(
    profession === "physiotherapist" ? "pro.checkedPhysio" : "pro.checkedNurse",
  );
}

/** "Female professional requested" for a visit's preference; null when there is none. */
export function preferenceText(
  t: I18n["t"],
  gender: string | null | undefined,
): string | null {
  return gender === "Female"
    ? t("pro.prefFemale")
    : gender === "Male"
      ? t("pro.prefMale")
      : null;
}

/** ISO weekdays (1 = Monday) as "Mon & Thu" or "Mon, Tue & Fri" in the current language. */
export function weekdayText(t: I18n["t"], days: number[]): string {
  const names = [...new Set(days)]
    .filter((d) => d >= 1 && d <= 7)
    .sort((a, b) => a - b)
    .map((d) => t(`day.${d}` as Parameters<I18n["t"]>[0]));
  if (names.length <= 1) return names.join("");
  return t("day.and", {
    first: names.slice(0, -1).join("، "),
    last: names[names.length - 1],
  });
}

export function genderOptions(
  t: I18n["t"],
): { value: GenderPreference; label: string }[] {
  return [
    { value: "", label: t("gender.none") },
    { value: "Female", label: t("gender.female") },
    { value: "Male", label: t("gender.male") },
  ];
}
