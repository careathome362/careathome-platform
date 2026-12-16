import { describe, expect, it } from "vitest";
import {
  courseStatusTone,
  progressPercent,
  weekdayLabel,
} from "../../src/modules/courses/display";

describe("care course display", () => {
  it("names weekdays in order", () => {
    expect(weekdayLabel([1, 4])).toBe("Mon & Thu");
    expect(weekdayLabel([5, 1, 3])).toBe("Mon, Wed & Fri");
    expect(weekdayLabel([7])).toBe("Sun");
  });
  it("turns progress into a whole percentage", () => {
    expect(progressPercent(2, 6)).toBe(33);
    expect(progressPercent(6, 6)).toBe(100);
    expect(progressPercent(0, 0)).toBe(0);
  });
  it("gives each status a tone", () => {
    expect(courseStatusTone("Completed")).toBe("success");
    expect(courseStatusTone("In Progress")).toBe("success");
    expect(courseStatusTone("Pending")).toBe("amber");
    expect(courseStatusTone("Not Started")).toBe("amber");
    expect(courseStatusTone("Cancelled")).toBe("danger");
    expect(courseStatusTone("Something else")).toBe("neutral");
  });
});

import { splitRequests } from "../../src/modules/courses/display";
describe("grouping a professional's open requests", () => {
  const base = {
    service_name: "Home nursing visit",
    duration_minutes: 60,
    price_minor: 350000,
    currency: "PKR",
    ends_at: "",
    area: "Peshawar",
    patient_label: "Ayesha K.",
    respond_by: "",
  };
  it("keeps single visits apart and gathers course visits by course", () => {
    const requests = [
      { ...base, id: "s1", starts_at: "2026-12-01T05:00:00Z", course_id: null },
      { ...base, id: "c1", starts_at: "2026-12-02T05:00:00Z", course_id: "k1" },
      { ...base, id: "c2", starts_at: "2026-12-09T05:00:00Z", course_id: "k1" },
      { ...base, id: "d1", starts_at: "2026-12-03T05:00:00Z", course_id: "k2" },
    ];
    const { singles, courses } = splitRequests(requests);
    expect(singles.map((r) => r.id)).toEqual(["s1"]);
    expect(
      courses.map((c) => [c.courseId, c.requests.map((r) => r.id)]),
    ).toEqual([
      ["k1", ["c1", "c2"]],
      ["k2", ["d1"]],
    ]);
  });
});
