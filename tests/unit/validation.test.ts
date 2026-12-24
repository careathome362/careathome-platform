import { describe, it, expect } from "vitest";
import {
  registrationSchema,
  loginSchema,
} from "../../src/modules/accounts/validation";
import {
  bookingSchema,
  visitInstant,
  visitTimeError,
  canTransition,
  states,
} from "../../src/modules/bookings/validation";
const patient = {
  name: "Demo Patient",
  email: "patient@example.test",
  password: "SyntheticPass123!",
  role: "patient",
};
describe("registration trust boundary", () => {
  it("permits patient signup", () =>
    expect(registrationSchema.safeParse(patient).success).toBe(true));
  it("rejects administrator selection", () =>
    expect(
      registrationSchema.safeParse({ ...patient, role: "admin" }).success,
    ).toBe(false));
  it("requires a provider profession", () =>
    expect(
      registrationSchema.safeParse({ ...patient, role: "provider" }).success,
    ).toBe(false));
  it("permits only supported professions", () =>
    expect(
      registrationSchema.safeParse({
        ...patient,
        role: "provider",
        profession: "doctor",
      }).success,
    ).toBe(false));
  it("accepts a pending provider's valid fields", () =>
    expect(
      registrationSchema.safeParse({
        ...patient,
        role: "provider",
        profession: "nurse",
        phone: "0300 1234567",
      }).success,
    ).toBe(true));
  it("rejects short passwords and malformed email", () => {
    expect(
      registrationSchema.safeParse({ ...patient, password: "short" }).success,
    ).toBe(false);
    expect(
      loginSchema.safeParse({ email: "invalid", password: "x" }).success,
    ).toBe(false);
  });
});
describe("phone sign-up (migration 059)", () => {
  const phoneOnly = {
    name: "Phone Patient",
    password: "SyntheticPass123!",
    role: "patient",
    phone: "0300 1234567",
    via: "sms",
  };
  it("accepts a mobile number instead of an email and stores one form", () => {
    const result = registrationSchema.safeParse(phoneOnly);
    expect(result.success).toBe(true);
    expect(result.data?.phone).toBe("+923001234567");
    expect(result.data?.email).toBeUndefined();
  });
  it("needs at least one contact", () =>
    expect(
      registrationSchema.safeParse({ ...phoneOnly, phone: "", via: "email" })
        .success,
    ).toBe(false));
  it("sends the first code only to a contact that was given", () => {
    expect(
      registrationSchema.safeParse({ ...patient, via: "sms" }).success,
    ).toBe(false);
    expect(
      registrationSchema.safeParse({ ...phoneOnly, via: "email" }).success,
    ).toBe(false);
  });
  it("accepts only Pakistani mobile numbers", () => {
    for (const phone of [
      "042 35761234",
      "+44 7700 900123",
      "0300 12345",
      "12345678901",
    ])
      expect(
        registrationSchema.safeParse({ ...phoneOnly, phone }).success,
      ).toBe(false);
  });
  it("needs a mobile number for professionals", () =>
    expect(
      registrationSchema.safeParse({
        ...patient,
        role: "provider",
        profession: "nurse",
      }).success,
    ).toBe(false));
  it("lowercases the email so one address opens one account", () =>
    expect(
      registrationSchema.safeParse({
        ...patient,
        email: "Patient@Example.TEST",
      }).data?.email,
    ).toBe("patient@example.test"));
  it("signs in with an email or a mobile number", () => {
    expect(
      loginSchema.safeParse({ email: "0300 1234567", password: "x" }).success,
    ).toBe(true);
    expect(
      loginSchema.safeParse({ email: "+923001234567", password: "x" }).success,
    ).toBe(true);
    expect(
      loginSchema.safeParse({ email: "a@b.test", password: "x" }).success,
    ).toBe(true);
  });
});
describe("booking validation", () => {
  it("rejects malformed UUID and missing location", () =>
    expect(
      bookingSchema.safeParse({
        service: "x",
        start: "tomorrow",
        address: "",
        area: "",
        requestKey: "x",
      }).success,
    ).toBe(false));
  it("removes client ownership and price fields", () => {
    const v = bookingSchema.parse({
      service: "10000000-0000-4000-8000-000000000001",
      start: "2027-01-01T10:00",
      address: "Synthetic address",
      area: "Peshawar",
      requestKey: "10000000-0000-4000-8000-000000000002",
      patient_id: "attacker",
      price_minor: 1,
    });
    expect(v).not.toHaveProperty("patient_id");
    expect(v).not.toHaveProperty("price_minor");
  });
  it("makes completed and cancelled terminal", () => {
    for (const status of states) {
      expect(canTransition("Completed", status)).toBe(false);
      expect(canTransition("Cancelled", status)).toBe(false);
    }
  });
  it("confirms only from a professional's pending request", () => {
    expect(canTransition("Requested", "Confirmed")).toBe(true);
    expect(canTransition("Requested", "Pending Assignment")).toBe(true);
    expect(canTransition("Pending Assignment", "Confirmed")).toBe(false);
    expect(canTransition("Pending Assignment", "Requested")).toBe(true);
    expect(canTransition("Reassignment Required", "Confirmed")).toBe(false);
    expect(canTransition("Reassignment Required", "Requested")).toBe(true);
  });
});

describe("visit date boundaries", () => {
  const now = Date.parse("2026-10-16T10:00:00Z");
  it("rejects rollover dates and unsupported timezones", () => {
    expect(visitInstant("2027-02-30T12:00", "UTC")).toBeNull();
    expect(visitInstant("2026-10-16T24:00", "UTC")).toBeNull();
    expect(visitInstant("2026-10-16T12:00", "Unknown")).toBeNull();
    expect(visitInstant("2028-02-29T12:00", "UTC")?.toISOString()).toBe(
      "2028-02-29T12:00:00.000Z",
    );
  });
  it("uses service timezone, not the browser timezone", () => {
    expect(visitTimeError("2026-10-16T14:59", "Asia/Karachi", now)).toContain(
      "future",
    );
    expect(visitTimeError("2026-10-16T15:01", "Asia/Karachi", now)).toBeNull();
    expect(visitInstant("2026-10-16T14:00", "Asia/Dubai")?.getTime()).toBe(now);
  });
  it("accepts the 180 day boundary and rejects later requests", () => {
    const boundary = new Date(now + 180 * 86400000).toISOString().slice(0, 16);
    expect(visitTimeError(boundary, "UTC", now)).toBeNull();
    expect(
      visitTimeError(
        new Date(now + 180 * 86400000 + 60000).toISOString().slice(0, 16),
        "UTC",
        now,
      ),
    ).toContain("180");
  });
});
