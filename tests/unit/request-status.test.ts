import { describe, expect, it } from "vitest";
import {
  cancellationOutcome,
  privateRequestOpen,
  requestPhase,
} from "../../src/modules/requests/status";
import { canTransition } from "../../src/modules/bookings/validation";

const now = Date.UTC(2026, 10, 28, 9);
const at = (hours: number) => new Date(now + hours * 3600000).toISOString();

describe("where an open request stands", () => {
  it("is getting offers while the window is open, then has no deal yet", () => {
    expect(
      requestPhase(
        { status: "Requested", provider_id: null, open_until: at(0.5) },
        now,
      ),
    ).toBe("offers");
    expect(
      requestPhase(
        { status: "Requested", provider_id: null, open_until: at(-0.1) },
        now,
      ),
    ).toBe("no-deal");
  });
  it("is not an open request once confirmed, for private requests, or for the care team", () => {
    expect(
      requestPhase(
        { status: "Confirmed", provider_id: "p", open_until: null },
        now,
      ),
    ).toBeNull();
    expect(
      requestPhase(
        { status: "Requested", provider_id: "p", open_until: null },
        now,
      ),
    ).toBeNull();
    expect(
      requestPhase(
        { status: "Pending Assignment", provider_id: null, open_until: null },
        now,
      ),
    ).toBeNull();
  });
});

describe("a private request whose professional may still answer, with a price of their own", () => {
  const request = {
    status: "Requested",
    provider_id: "p",
    accepted_at: null,
    respond_by: at(0.5),
  };
  it("is open while the reply window runs", () => {
    expect(privateRequestOpen(request, now)).toBe(true);
  });
  it("is closed once answered or past the window, and is not an open or care-team request", () => {
    expect(privateRequestOpen({ ...request, accepted_at: at(-0.1) }, now)).toBe(
      false,
    );
    expect(privateRequestOpen({ ...request, respond_by: at(-0.1) }, now)).toBe(
      false,
    );
    expect(privateRequestOpen({ ...request, respond_by: null }, now)).toBe(
      false,
    );
    expect(privateRequestOpen({ ...request, provider_id: null }, now)).toBe(
      false,
    );
    expect(privateRequestOpen({ ...request, status: "Confirmed" }, now)).toBe(
      false,
    );
  });
});

describe("what a cancellation will cost", () => {
  it("is free for a patient at least 6 hours ahead, then 20% late", () => {
    expect(cancellationOutcome(at(7), "patient", now)).toEqual({
      late: false,
      strike: false,
      feePercent: 0,
    });
    expect(cancellationOutcome(at(5), "patient", now)).toEqual({
      late: true,
      strike: false,
      feePercent: 20,
    });
  });
  it("is a strike for a professional less than 12 hours ahead", () => {
    expect(cancellationOutcome(at(20), "provider", now)).toEqual({
      late: false,
      strike: false,
      feePercent: 0,
    });
    expect(cancellationOutcome(at(10), "provider", now)).toEqual({
      late: true,
      strike: true,
      feePercent: 0,
    });
  });
  it("follows the administrator's policy numbers", () => {
    expect(
      cancellationOutcome(at(5), "patient", now, {
        freeHours: 4,
        strikeHours: 12,
        feePercent: 25,
      }),
    ).toEqual({ late: false, strike: false, feePercent: 0 });
    expect(
      cancellationOutcome(at(3), "patient", now, {
        freeHours: 4,
        strikeHours: 12,
        feePercent: 25,
      }),
    ).toEqual({ late: true, strike: false, feePercent: 25 });
  });
});

describe("visit status moves", () => {
  it("allows a professional's cancellation to re-open a confirmed visit", () => {
    expect(canTransition("Confirmed", "Requested")).toBe(true);
  });
});
