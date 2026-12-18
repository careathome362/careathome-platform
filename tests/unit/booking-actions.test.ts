import { describe, expect, it } from "vitest";
import { definitions } from "../../src/modules/care/action-definitions";
import { safeError } from "../../src/modules/care/action-errors";
import { bookingSchema } from "../../src/modules/bookings/validation";

const booking = "3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const provider = "7a6b5c4d-3e2f-4a1b-9c8d-7e6f5a4b3c2d";

describe("booking decision actions", () => {
  it("accept needs a booking id", () => {
    expect(definitions.accept.rpc).toBe("accept_visit");
    expect(
      definitions.accept.schema.safeParse({ p_booking: booking }).success,
    ).toBe(true);
    expect(definitions.accept.schema.safeParse({}).success).toBe(false);
  });
  it("accept takes an optional supplies estimate in whole rupees", () => {
    const parse = (v: unknown) =>
      definitions.accept.schema.safeParse({
        p_booking: booking,
        p_supplies: v,
      });
    expect(parse("500").data).toMatchObject({ p_supplies: 50000 });
    expect(parse("").data).toMatchObject({ p_supplies: null });
    expect(parse("0").data).toMatchObject({ p_supplies: null });
    expect(parse("50001").success).toBe(false);
    expect(parse("12.5").success).toBe(false);
  });
  it("decline needs a booking id and a reason", () => {
    expect(definitions.decline.rpc).toBe("decline_booking");
    expect(
      definitions.decline.schema.safeParse({
        p_booking: booking,
        p_reason: "Outside my area",
      }).success,
    ).toBe(true);
    expect(
      definitions.decline.schema.safeParse({ p_reason: "Outside my area" })
        .success,
    ).toBe(false);
  });
  it("choose needs a booking and a professional", () => {
    expect(definitions.choose.rpc).toBe("choose_provider");
    expect(
      definitions.choose.schema.safeParse({
        p_booking: booking,
        p_provider: provider,
      }).success,
    ).toBe(true);
    expect(
      definitions.choose.schema.safeParse({ p_provider: provider }).success,
    ).toBe(false);
  });
  it("settings include the response window and lead time", () => {
    const valid = {
      p_timezone: "Asia/Karachi",
      p_currency: "PKR",
      p_buffer: "30",
      p_cutoff: "24",
      p_expiry: "on",
      p_mfa: "",
      p_window: "24",
      p_lead: "12",
    };
    expect(definitions.settings.schema.safeParse(valid).success).toBe(true);
    expect(
      definitions.settings.schema.safeParse({ ...valid, p_window: "0" })
        .success,
    ).toBe(false);
    expect(
      definitions.settings.schema.safeParse({ ...valid, p_lead: "49" }).success,
    ).toBe(false);
  });
  it("a commission change has a rate from 0 to 50%, an optional start and a reason", () => {
    const valid = {
      p_percent: "12.5",
      p_starts_at: null,
      p_reason: "Platform costs",
    };
    const ok = (v: object) =>
      definitions.commission.schema.safeParse({ ...valid, ...v }).success;
    expect(ok({})).toBe(true);
    expect(ok({ p_starts_at: "2027-01-01T00:00:00.000Z" })).toBe(true);
    expect(ok({ p_percent: "60" })).toBe(false);
    expect(ok({ p_percent: "-1" })).toBe(false);
    expect(ok({ p_reason: "x" })).toBe(false);
  });
});

describe("booking request form", () => {
  const base = {
    service: booking,
    start: "2026-12-01T10:00",
    address: "12 Garden Lane",
    area: "Peshawar",
    requestKey: provider,
  };
  it("accepts no professional or a professional id", () => {
    expect(bookingSchema.safeParse({ ...base, provider: "" }).success).toBe(
      true,
    );
    expect(bookingSchema.safeParse({ ...base, provider }).success).toBe(true);
    expect(bookingSchema.safeParse(base).success).toBe(true);
  });
  it("rejects a malformed professional id", () => {
    expect(bookingSchema.safeParse({ ...base, provider: "abc" }).success).toBe(
      false,
    );
  });
});

describe("messages shown after an action", () => {
  it("passes booking decision messages through unchanged", () => {
    for (const message of [
      "Professional unavailable",
      "Visit too soon for a decision",
      "Request is no longer open",
      "You are no longer available for this visit",
      "This professional already declined this visit",
      "Reason is required",
      "Provider is ineligible or unavailable for this visit",
      "Booking must be in an assignment queue with a future time and reason",
    ])
      expect(safeError(message)).toBe(message);
  });
  it("hides unexpected database errors", () => {
    expect(
      safeError('duplicate key value violates unique constraint "x"'),
    ).toMatch(/^Unable to save/);
  });
});
