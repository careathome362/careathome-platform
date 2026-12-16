import { describe, expect, it } from "vitest";
import {
  bookingDisplayLabel,
  bookingStatusLabel,
  isOverdueRequest,
  startsInFuture,
} from "../../src/modules/bookings/status";
import { bookingStatusGuidance } from "../../src/modules/bookings/validation";

describe("booking status names on screen", () => {
  it("uses SRS wording for waiting states", () => {
    expect(bookingStatusLabel("Requested")).toBe("Pending");
    expect(bookingStatusLabel("Requested", true)).toBe("Pending");
    expect(bookingStatusLabel("Requested", false)).toBe("Pending review");
    expect(bookingStatusLabel("Pending Assignment")).toBe(
      "Finding a professional",
    );
    expect(bookingStatusLabel("Reassignment Required")).toBe(
      "Finding a new professional",
    );
  });
  it("keeps the other stored names", () => {
    for (const status of ["Confirmed", "In Progress", "Completed", "Cancelled"])
      expect(bookingStatusLabel(status)).toBe(status);
  });
  it("explains that a pending request waits for the professional", () => {
    expect(bookingStatusGuidance("Requested")).toBe(
      "Your request is waiting for the professional to accept. You'll be notified as soon as they respond.",
    );
    expect(bookingStatusGuidance("Pending Assignment")).toBe(
      "Your care team is finding a professional for this visit. It is not confirmed yet.",
    );
    expect(bookingStatusGuidance("Reassignment Required")).toBe(
      "Your previous professional can no longer attend. Your care team is finding a replacement; the new professional must accept before the visit is confirmed.",
    );
  });
});

describe("overdue requests", () => {
  const now = Date.parse("2026-11-20T10:00:00Z");
  const open = {
    status: "Requested",
    provider_id: "p1",
    accepted_at: null,
    respond_by: "2026-11-20T12:00:00Z",
  };
  it("is overdue only for an unaccepted request past its deadline", () => {
    expect(isOverdueRequest(open, now)).toBe(false);
    expect(
      isOverdueRequest({ ...open, respond_by: "2026-11-20T09:59:00Z" }, now),
    ).toBe(true);
    expect(
      isOverdueRequest(
        {
          ...open,
          respond_by: "2026-11-20T09:59:00Z",
          accepted_at: "2026-11-20T09:00:00Z",
        },
        now,
      ),
    ).toBe(false);
    expect(
      isOverdueRequest({ ...open, status: "Confirmed", respond_by: null }, now),
    ).toBe(false);
  });
  it("labels an unanswered request as No reply", () => {
    expect(
      bookingDisplayLabel({ ...open, respond_by: "2026-11-20T09:59:00Z" }, now),
    ).toBe("No reply");
    expect(bookingDisplayLabel(open, now)).toBe("Pending");
    expect(
      bookingDisplayLabel(
        { ...open, provider_id: null, respond_by: null },
        now,
      ),
    ).toBe("Pending review");
  });
});

describe("open request labels", () => {
  it("shows Getting offers while the window is open, then No deal yet", () => {
    const now = Date.parse("2026-11-20T10:00:00Z");
    const request = {
      status: "Requested",
      provider_id: null,
      accepted_at: null,
      respond_by: null,
    };
    expect(
      bookingDisplayLabel(
        { ...request, open_until: "2026-11-20T10:30:00Z" },
        now,
      ),
    ).toBe("Getting offers");
    expect(
      bookingDisplayLabel(
        { ...request, open_until: "2026-11-20T09:30:00Z" },
        now,
      ),
    ).toBe("No deal yet");
    expect(bookingDisplayLabel({ ...request, open_until: null }, now)).toBe(
      "Pending review",
    );
  });
});

describe("future visits", () => {
  it("is true only for a start time after now", () => {
    const now = Date.parse("2026-11-20T10:00:00Z");
    expect(startsInFuture("2026-11-20T10:01:00Z", now)).toBe(true);
    expect(startsInFuture("2026-11-20T09:59:00Z", now)).toBe(false);
  });
});
