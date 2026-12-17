import { describe, expect, it } from "vitest";
import {
  percentChange,
  weekStarts,
  weeklyCounts,
  weeklySums,
} from "../../src/modules/admin/stats";

const now = Date.parse("2026-12-17T12:00:00Z");
const daysAgo = (d: number) => new Date(now - d * 86400000).toISOString();

describe("admin weekly stats", () => {
  it("puts each time in its seven-day window, newest last", () => {
    const counts = weeklyCounts(
      [
        daysAgo(1),
        daysAgo(2),
        daysAgo(8),
        daysAgo(55),
        daysAgo(60),
        null,
        "bad",
      ],
      now,
      8,
    );
    expect(counts).toHaveLength(8);
    expect(counts[7]).toBe(2);
    expect(counts[6]).toBe(1);
    expect(counts[0]).toBe(1);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(4);
  });
  it("sums values and ignores the future", () => {
    expect(
      weeklySums(
        [
          { at: daysAgo(3), value: 3500 },
          { at: daysAgo(4), value: 1500 },
          { at: new Date(now + 3600000).toISOString(), value: 999 },
        ],
        now,
        2,
      ),
    ).toEqual([0, 5000]);
  });
  it("lists window starts oldest first", () => {
    const starts = weekStarts(now, 2);
    expect(starts[1] - starts[0]).toBe(7 * 86400000);
    expect(now - starts[1]).toBe(7 * 86400000);
  });
  it("computes percent change", () => {
    expect(percentChange(12, 10)).toBe(20);
    expect(percentChange(5, 0)).toBeNull();
  });
});
