import { describe, expect, it } from "vitest";
import {
  dayTimes,
  groupByDay,
  localInputValue,
  nextDays,
  specialtyList,
  starShares,
} from "../../src/modules/care/profile-format";

describe("specialtyList", () => {
  it("splits free text into tidy, unique chips", () => {
    expect(
      specialtyList("wound care, Elderly care; wound care / diabetes."),
    ).toEqual(["Wound care", "Elderly care", "Diabetes"]);
  });
  it("drops empty, tiny and very long items and caps the count", () => {
    expect(specialtyList("")).toEqual([]);
    expect(specialtyList(null)).toEqual([]);
    expect(specialtyList("a, " + "x".repeat(80) + ", Stroke rehab")).toEqual([
      "Stroke rehab",
    ]);
    expect(specialtyList("a1,b2,c3,d4,e5", 3)).toHaveLength(3);
  });
});

describe("time helpers", () => {
  it("writes an instant as a datetime-local value in the service time zone", () => {
    expect(localInputValue("2026-12-18T05:30:00Z", "Asia/Karachi")).toBe(
      "2026-12-18T10:30",
    );
    expect(localInputValue("2026-12-18T20:00:00Z", "Asia/Karachi")).toBe(
      "2026-12-19T01:00",
    );
  });
  it("groups free times by local day", () => {
    const groups = groupByDay(
      ["2026-12-18T05:00:00Z", "2026-12-18T06:00:00Z", "2026-12-18T19:30:00Z"],
      "Asia/Karachi",
    );
    expect(groups.map((g) => [g.day, g.times.length])).toEqual([
      ["2026-12-18", 2],
      ["2026-12-19", 1],
    ]);
  });
  it("lists the next days from today in the time zone", () => {
    const days = nextDays(3, "Asia/Karachi", new Date("2026-12-17T20:00:00Z"));
    expect(days).toEqual(["2026-12-18", "2026-12-19", "2026-12-20"]);
  });
  it("lists times of day", () => {
    expect(dayTimes(8, 10, 60)).toEqual(["08:00", "09:00", "10:00"]);
    expect(dayTimes(8, 9)).toEqual(["08:00", "08:30", "09:00"]);
  });
});

describe("starShares", () => {
  it("gives each star row its share, five stars first", () => {
    const rows = starShares({ "5": 3, "4": 1, "3": 0, "2": 0, "1": 0 });
    expect(rows[0]).toEqual({ stars: 5, count: 3, percent: 75 });
    expect(rows[1].percent).toBe(25);
    expect(rows.map((r) => r.stars)).toEqual([5, 4, 3, 2, 1]);
  });
  it("is all zeros with no reviews", () => {
    expect(starShares(null).every((r) => r.percent === 0)).toBe(true);
  });
});
