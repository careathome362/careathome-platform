import { describe, expect, it } from "vitest";
import { bookingStatusLabel } from "../../src/modules/bookings/status";
import { bookingStatusGuidance } from "../../src/modules/bookings/validation";

describe("booking status names on screen", () => {
  it("uses SRS wording for waiting states", () => {
    expect(bookingStatusLabel("Requested")).toBe("Pending");
    expect(bookingStatusLabel("Requested", true)).toBe("Pending");
    expect(bookingStatusLabel("Requested", false)).toBe("Pending review");
    expect(bookingStatusLabel("Pending Assignment")).toBe("Finding a professional");
    expect(bookingStatusLabel("Reassignment Required")).toBe("Finding a new professional");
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
