import { describe, expect, it } from "vitest";
import {
  groupVisits,
  inAdminTab,
  needsAdmin,
  parseAdminTab,
  parseVisitView,
  visitGroup,
  visitView,
} from "../../src/modules/bookings/views";

const now = Date.parse("2026-12-18T06:00:00Z"); // 11:00 in Karachi
const tz = "Asia/Karachi";
const at = (iso: string, status = "Confirmed") => ({ status, starts_at: iso });

describe("visit tabs", () => {
  it("sorts statuses into upcoming, past and cancelled", () => {
    expect(visitView("Requested")).toBe("upcoming");
    expect(visitView("Reassignment Required")).toBe("upcoming");
    expect(visitView("In Progress")).toBe("upcoming");
    expect(visitView("Completed")).toBe("past");
    expect(visitView("Cancelled")).toBe("cancelled");
  });

  it("accepts only known tab names", () => {
    expect(parseVisitView("past")).toBe("past");
    expect(parseVisitView("Completed")).toBeNull();
    expect(parseVisitView(undefined)).toBeNull();
  });

  it("groups coming visits by day in the clinic's time zone", () => {
    expect(visitGroup(at("2026-12-18T12:00:00Z"), tz, now)).toBe("today");
    expect(visitGroup(at("2026-12-18T02:00:00Z"), tz, now)).toBe("today");
    expect(visitGroup(at("2026-12-17T10:00:00Z"), tz, now)).toBe("late");
    expect(visitGroup(at("2026-12-20T10:00:00Z"), tz, now)).toBe("week");
    expect(visitGroup(at("2027-01-10T10:00:00Z"), tz, now)).toBe("later");
    expect(visitGroup(at("2026-12-20T10:00:00Z", "Completed"), tz, now)).toBe(
      "past",
    );
  });

  it("orders groups and runs coming visits soonest first", () => {
    const groups = groupVisits(
      [
        at("2026-12-10T10:00:00Z", "Completed"),
        at("2026-12-22T10:00:00Z"),
        at("2026-12-19T10:00:00Z"),
        at("2026-12-12T10:00:00Z", "Completed"),
        at("2026-12-18T09:00:00Z", "Cancelled"),
      ],
      tz,
      now,
    );
    expect(groups.map((g) => g.key)).toEqual(["week", "past", "cancelled"]);
    expect(groups[0].visits.map((v) => v.starts_at)).toEqual([
      "2026-12-19T10:00:00Z",
      "2026-12-22T10:00:00Z",
    ]);
    expect(groups[1].visits[0].starts_at).toBe("2026-12-12T10:00:00Z");
  });
});

describe("administrator visit tabs", () => {
  const v = (
    status: string,
    provider: string | null,
    iso = "2026-12-20T10:00:00Z",
  ) => ({
    status,
    provider_id: provider,
    starts_at: iso,
  });
  it("puts work for the care team under Needs action", () => {
    expect(needsAdmin(v("Pending Assignment", null), false)).toBe(true);
    expect(needsAdmin(v("Requested", null), false)).toBe(true);
    expect(needsAdmin(v("Requested", "p1"), false)).toBe(false);
    expect(needsAdmin(v("Requested", "p1"), true)).toBe(true);
    expect(needsAdmin(v("Confirmed", "p1"), false)).toBe(false);
  });
  it("splits active visits into today and upcoming", () => {
    const today = v("Confirmed", "p1", "2026-12-18T12:00:00Z");
    const soon = v("Confirmed", "p1");
    expect(inAdminTab("today", today, false, tz, now)).toBe(true);
    expect(inAdminTab("upcoming", today, false, tz, now)).toBe(false);
    expect(inAdminTab("upcoming", soon, false, tz, now)).toBe(true);
    expect(inAdminTab("past", v("Completed", "p1"), false, tz, now)).toBe(true);
    expect(parseAdminTab("action")).toBe("action");
    expect(parseAdminTab("x")).toBeNull();
  });
});
