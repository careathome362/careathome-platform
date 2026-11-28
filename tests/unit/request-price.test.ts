import { describe, expect, it } from "vitest";
import { clampToBand, priceBand } from "../../src/modules/requests/price";

describe("the 70–150% price band", () => {
  it("rounds inward to Rs 100 steps", () => {
    expect(priceBand(350000)).toEqual({ min: 250000, max: 520000 });
    // A standard price that is not round still gives Rs 100 steps inside 70–150%.
    expect(priceBand(333300)).toEqual({ min: 240000, max: 490000 });
  });
  it("follows the administrator's percentages", () => {
    expect(priceBand(400000, 80, 120)).toEqual({ min: 320000, max: 480000 });
  });
  it("keeps a price inside the band, on a Rs 100 step", () => {
    const band = priceBand(350000);
    expect(clampToBand(600000, band)).toBe(520000);
    expect(clampToBand(100000, band)).toBe(250000);
    expect(clampToBand(374000, band)).toBe(370000);
    expect(clampToBand(375000, band)).toBe(380000);
  });
});
