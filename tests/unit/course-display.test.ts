import { describe, expect, it } from "vitest";
import { courseStatusTone, progressPercent, weekdayLabel } from "../../src/modules/courses/display";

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
