import { describe, expect, it } from "vitest";
import { definitions } from "../../src/modules/care/action-definitions";
import {
  openRequestSchema,
  openRequestError,
} from "../../src/modules/requests/validation";
import { safeError } from "../../src/modules/care/action-errors";

describe("messages people may see after an open request or cancellation action", () => {
  it("shows the database's own words for every expected refusal", () => {
    for (const message of [
      "This request is no longer open",
      "This professional is no longer free. Choose another offer",
      "Price outside the allowed range",
      "Visit too soon for offers",
      "Too many offer changes. Try again later",
      "Keep the note under 200 characters",
      "No live offer to withdraw",
      "This request is still open",
      "Choose a reason",
      "Add a short note about the reason",
      "Keep the note under 300 characters",
      "This visit has already started",
      "Cancel course visits from the care course page",
      "This professional is not paused",
    ])
      expect(safeError(message), message).toBe(message);
  });
});

const booking = "3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const offer = "7a6b5c4d-3e2f-4a1b-9c8d-7e6f5a4b3c2d";

describe("open request actions", () => {
  it("an offer needs a booking and a whole-rupee price, and a short note", () => {
    expect(definitions.offer.rpc).toBe("offer_visit");
    expect(
      definitions.offer.schema.safeParse({
        p_booking: booking,
        p_price: "380000",
        p_note: "",
      }).success,
    ).toBe(true);
    expect(
      definitions.offer.schema.safeParse({ p_booking: booking, p_price: "abc" })
        .success,
    ).toBe(false);
    expect(
      definitions.offer.schema.safeParse({
        p_booking: booking,
        p_price: "380000",
        p_note: "x".repeat(201),
      }).success,
    ).toBe(false);
  });
  it("maps the other open request steps to their database functions", () => {
    expect(definitions["withdraw-offer"].rpc).toBe("withdraw_offer");
    expect(definitions["choose-offer"].rpc).toBe("choose_offer");
    expect(
      definitions["choose-offer"].schema.safeParse({ p_offer: offer }).success,
    ).toBe(true);
    expect(definitions.repost.rpc).toBe("repost_request");
    expect(
      definitions.repost.schema.safeParse({
        p_booking: booking,
        p_price: "420000",
      }).success,
    ).toBe(true);
    expect(definitions["care-team"].rpc).toBe("hand_to_care_team");
  });
  it("a cancellation needs one of the listed reasons", () => {
    expect(definitions["cancel-visit"].rpc).toBe("cancel_visit");
    expect(
      definitions["cancel-visit"].schema.safeParse({
        p_booking: booking,
        p_reason_code: "plans_changed",
        p_note: "",
      }).success,
    ).toBe(true);
    expect(
      definitions["cancel-visit"].schema.safeParse({
        p_booking: booking,
        p_reason_code: "bored",
      }).success,
    ).toBe(false);
    expect(
      definitions["cancel-visit"].schema.safeParse({
        p_booking: booking,
        p_reason_code: "other",
        p_note: "x".repeat(301),
      }).success,
    ).toBe(false);
  });
  it("lifting a pause needs a reason; the policy needs every number", () => {
    expect(
      definitions["lift-pause"].schema.safeParse({
        p_provider: offer,
        p_reason: "ok",
      }).success,
    ).toBe(false);
    const policy = {
      p_open_request_minutes: "60",
      p_min_notice_minutes: "120",
      p_open_request_lead_minutes: "60",
      p_price_band_min_percent: "70",
      p_price_band_max_percent: "150",
      p_patient_free_cancel_hours: "6",
      p_late_cancel_fee_percent: "20",
      p_provider_strike_hours: "12",
      p_strike_limit: "3",
      p_strike_window_days: "30",
      p_pause_days: "7",
    };
    expect(definitions["request-policy"].rpc).toBe("save_request_policy");
    expect(definitions["request-policy"].schema.safeParse(policy).success).toBe(
      true,
    );
    expect(
      definitions["request-policy"].schema.safeParse({
        ...policy,
        p_late_cancel_fee_percent: "150",
      }).success,
    ).toBe(false);
  });
});

describe("posting an open request", () => {
  const form = {
    service: booking,
    start: "2026-12-01T15:00",
    address: "12 Garden Lane, Peshawar",
    area: "Peshawar",
    requestKey: offer,
    gender: "",
    price: "370000",
    lat: "",
    lng: "",
  };
  it("accepts the wizard's fields with a price in minor units", () => {
    const parsed = openRequestSchema.safeParse(form);
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.price).toBe(370000);
  });
  it("refuses a missing or broken price", () => {
    expect(openRequestSchema.safeParse({ ...form, price: "" }).success).toBe(
      false,
    );
    expect(
      openRequestSchema.safeParse({ ...form, price: "12.5" }).success,
    ).toBe(false);
  });
  it("explains database refusals in plain words", () => {
    expect(
      openRequestError("Price outside the allowed range", {
        min: 250000,
        max: 520000,
      }),
    ).toBe("Choose a price between Rs 2,500 and Rs 5,200.");
    expect(
      openRequestError("Visit too soon for offers", { min: 0, max: 0 }, 120),
    ).toBe(
      "Choose a time at least 2 hours from now, so professionals have time to respond.",
    );
    expect(openRequestError("Too many open requests", { min: 0, max: 0 })).toBe(
      "You already have 3 open requests. Choose an offer or cancel one first.",
    );
    expect(
      openRequestError("You already have an open request at this time", {
        min: 0,
        max: 0,
      }),
    ).toBe(
      "You already have an open request at this time. Choose an offer there or cancel it first.",
    );
    expect(
      openRequestError("something unexpected", { min: 0, max: 0 }),
    ).toContain("could not post your request");
  });
});
