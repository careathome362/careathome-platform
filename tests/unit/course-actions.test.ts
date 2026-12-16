import { describe, expect, it, vi } from "vitest";
import { definitions } from "../../src/modules/care/action-definitions";
import { safeError } from "../../src/modules/care/action-errors";
import { courseSchema } from "../../src/modules/courses/validation";
import { createDataClient } from "../../src/lib/database/data-client";

const course = "3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const provider = "7a6b5c4d-3e2f-4a1b-9c8d-7e6f5a4b3c2d";

describe("care course actions", () => {
  it("maps each course action to its database function", () => {
    expect(definitions.accept_course.rpc).toBe("accept_course");
    expect(definitions.decline_course.rpc).toBe("decline_course");
    expect(definitions.offer_course.rpc).toBe("offer_course");
    expect(definitions.choose_course.rpc).toBe("choose_course_provider");
    expect(definitions.cancel_course.rpc).toBe("cancel_course");
    for (const op of [
      "accept_course",
      "decline_course",
      "offer_course",
      "choose_course",
      "cancel_course",
    ])
      expect(definitions[op].tab).toBe("courses");
  });
  it("validates the fields each action needs", () => {
    expect(
      definitions.accept_course.schema.safeParse({ p_course: course }).success,
    ).toBe(true);
    expect(definitions.accept_course.schema.safeParse({}).success).toBe(false);
    expect(
      definitions.decline_course.schema.safeParse({
        p_course: course,
        p_reason: "Outside my area",
      }).success,
    ).toBe(true);
    expect(
      definitions.offer_course.schema.safeParse({
        p_course: course,
        p_provider: provider,
        p_reason: "Covers Mondays",
      }).success,
    ).toBe(true);
    expect(
      definitions.offer_course.schema.safeParse({
        p_course: course,
        p_reason: "Covers Mondays",
      }).success,
    ).toBe(false);
    expect(
      definitions.choose_course.schema.safeParse({
        p_course: course,
        p_provider: provider,
      }).success,
    ).toBe(true);
    expect(
      definitions.cancel_course.schema.safeParse({
        p_course: course,
        p_reason: "Moving",
      }).success,
    ).toBe(true);
  });
  it("shows course messages unchanged", () => {
    for (const message of [
      "Choose 1 to 3 weekdays",
      "Choose 2 to 12 visits",
      "Start on one of the chosen weekdays",
      "Choose a course within 180 days",
      "Use the course actions for this visit",
      "Reschedule course visits after the professional accepts",
    ])
      expect(safeError(message)).toBe(message);
  });
});

describe("care course request form", () => {
  const base = {
    service: course,
    start: "2026-12-07T10:00",
    weekdays: ["1", "4"],
    visits: "6",
    address: "12 Garden Lane",
    area: "Peshawar",
    requestKey: provider,
    provider: "",
  };
  it("accepts a weekly course of 2 to 12 visits on 1 to 3 weekdays", () => {
    const parsed = courseSchema.safeParse(base);
    expect(parsed.success).toBe(true);
    expect(parsed.data?.weekdays).toEqual([1, 4]);
    expect(parsed.data?.visits).toBe(6);
  });
  it("rejects too many visits or weekdays", () => {
    expect(courseSchema.safeParse({ ...base, visits: "13" }).success).toBe(
      false,
    );
    expect(
      courseSchema.safeParse({ ...base, weekdays: ["1", "2", "3", "4"] })
        .success,
    ).toBe(false);
    expect(courseSchema.safeParse({ ...base, weekdays: [] }).success).toBe(
      false,
    );
  });
});

describe("course data access", () => {
  it("reads courses and candidates as rows", async () => {
    const execute = vi.fn().mockResolvedValue({ rows: [{ id: "a" }] });
    const client = createDataClient(execute);
    for (const name of ["course_overview", "course_candidates"]) {
      const result = await client.rpc(name, {});
      expect(result.data).toEqual([{ id: "a" }]);
    }
    expect(() => client.from("care_courses")).not.toThrow();
    for (const name of [
      "course_schedule",
      "course_conflicts",
      "request_course",
      "accept_course",
      "decline_course",
      "offer_course",
      "choose_course_provider",
      "cancel_course",
    ])
      expect((await client.rpc(name, {})).error).toBeNull();
  });
});
