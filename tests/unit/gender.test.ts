import { describe, expect, it } from "vitest";
import {
  genderMismatch,
  genderPreferenceOptions,
  preferenceLabel,
  professionalLabel,
} from "../../src/modules/bookings/gender";
import { bookingSchema } from "../../src/modules/bookings/validation";
import { courseSchema } from "../../src/modules/courses/validation";
import { definitions } from "../../src/modules/care/action-definitions";
import { safeError } from "../../src/modules/care/action-errors";

const id = "3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const visit = {
  service: id,
  start: "2027-01-04T10:00",
  address: "12 Garden Lane",
  area: "Peshawar",
  requestKey: id,
};
const profile = {
  p_name: "Sara Ahmed",
  p_qualifications: "Synthetic qualification",
  p_experience: "4",
  p_specialisation: "",
  p_areas: ["Peshawar"],
  p_bio: "",
  p_phone: "+920000000000",
  p_services: [id],
};

describe("female or male professional choice", () => {
  it("offers no preference, female and male", () => {
    expect(genderPreferenceOptions.map((o) => o.label)).toEqual([
      "No preference",
      "Female professional",
      "Male professional",
    ]);
  });
  it("labels professionals and requests", () => {
    expect(professionalLabel("Female", "nurse")).toBe("Female nurse");
    expect(professionalLabel("Male", "physiotherapist")).toBe(
      "Male physiotherapist",
    );
    expect(professionalLabel(null, "nurse")).toBe("Nurse");
    expect(preferenceLabel("Female")).toBe("Female professional requested");
    expect(preferenceLabel(null)).toBeNull();
    expect(preferenceLabel("")).toBeNull();
  });
  it("booking and course forms accept only no preference, Female or Male", () => {
    expect(bookingSchema.parse(visit).gender).toBe("");
    expect(bookingSchema.parse({ ...visit, gender: "Female" }).gender).toBe(
      "Female",
    );
    expect(bookingSchema.safeParse({ ...visit, gender: "Other" }).success).toBe(
      false,
    );
    const course = { ...visit, weekdays: ["1"], visits: "4" };
    expect(courseSchema.parse({ ...course, gender: "Male" }).gender).toBe(
      "Male",
    );
    expect(
      courseSchema.safeParse({ ...course, gender: "female" }).success,
    ).toBe(false);
  });
  it("the professional profile requires Female or Male", () => {
    const schema = definitions.provider.schema;
    expect(schema.safeParse({ ...profile, p_gender: "Female" }).success).toBe(
      true,
    );
    expect(schema.safeParse({ ...profile, p_gender: "" }).success).toBe(false);
    expect(schema.safeParse(profile).success).toBe(false);
  });
  it("shows the mismatch message unchanged", () => {
    expect(safeError(genderMismatch)).toBe(genderMismatch);
    expect(
      safeError("Choose a female or male professional, or no preference"),
    ).toBe("Choose a female or male professional, or no preference");
  });
});
