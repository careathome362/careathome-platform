import { describe, expect, it } from "vitest";
import {
  dailySeries,
  shiftDay,
  toCheckins,
  weekAverage,
  weekChange,
} from "../../src/modules/progress/wellbeing";

const rows = [
  { day: "2026-12-17", score: 4, note: "" },
  { day: new Date("2026-12-16T00:00:00Z"), score: "5", note: null },
  { day: "2026-12-10", score: 2, note: "Tired" },
  { day: "2026-12-09", score: 3, note: "" },
  { day: "bad", score: 3, note: "" },
  { day: "2026-12-08", score: 9, note: "" },
];

describe("wellbeing helpers", () => {
  it("normalises rows and drops invalid ones", () => {
    const c = toCheckins(rows);
    expect(c.map((x) => x.day)).toEqual([
      "2026-12-17",
      "2026-12-16",
      "2026-12-10",
      "2026-12-09",
    ]);
    expect(c[1]).toEqual({ day: "2026-12-16", score: 5, note: "" });
    expect(toCheckins(null)).toEqual([]);
  });
  it("shifts days across month ends", () => {
    expect(shiftDay("2026-12-01", -1)).toBe("2026-11-30");
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("builds a daily series with gaps, oldest first", () => {
    const s = dailySeries(toCheckins(rows), "2026-12-17", 3);
    expect(s).toEqual([
      { day: "2026-12-15", score: null },
      { day: "2026-12-16", score: 5 },
      { day: "2026-12-17", score: 4 },
    ]);
  });
  it("averages a week and compares it with the week before", () => {
    const c = toCheckins(rows);
    expect(weekAverage(c, "2026-12-17")).toEqual({ average: 4.5, count: 2 });
    expect(weekAverage(c, "2026-12-10")).toEqual({ average: 2.5, count: 2 });
    expect(weekChange(c, "2026-12-17")).toBe(80);
    expect(weekChange([], "2026-12-17")).toBeNull();
  });
});
