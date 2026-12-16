import { describe, expect, it } from "vitest";
import {
  declineReason,
  declineReasons,
} from "../../src/modules/bookings/decline";

describe("decline reasons", () => {
  it("offers the four agreed reasons", () => {
    expect(declineReasons).toEqual([
      "Not available at this time",
      "Outside my area",
      "Service not suitable",
      "Other",
    ]);
  });
  it("uses the chosen reason and adds an optional note", () => {
    expect(declineReason("Outside my area", "")).toBe("Outside my area");
    expect(declineReason("Outside my area", "  Too far from my base ")).toBe(
      "Outside my area: Too far from my base",
    );
  });
  it("requires a note for Other and rejects unknown reasons", () => {
    expect(declineReason("Other", "  ")).toBe("");
    expect(declineReason("Other", "Family emergency")).toBe(
      "Other: Family emergency",
    );
    expect(declineReason("Because", "note")).toBe("");
  });
});
