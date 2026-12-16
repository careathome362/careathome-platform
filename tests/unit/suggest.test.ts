import { describe, expect, it } from "vitest";
import {
  assignmentNote,
  dayIn,
  rankProfessionals,
  scoreProfessional,
} from "../../src/modules/bookings/suggest";

const none = {
  preferredProviderId: null,
  previousCarers: new Set<string>(),
  visitsThatDay: new Map<string, number>(),
};
const pro = (
  id: string,
  extra: Partial<Parameters<typeof scoreProfessional>[0]> = {},
) => ({
  id,
  public_name: "Pro " + id,
  experience_years: 0,
  ...extra,
});

describe("suggested professionals (FR-048, FR-049, BR-009)", () => {
  it("scores within 0–100 and explains every point", () => {
    const full = scoreProfessional(
      pro("a", {
        experience_years: 15,
        rating: 5,
        review_count: 1000,
        documents_checked: true,
      }),
      {
        preferredProviderId: "a",
        previousCarers: new Set(["a"]),
        visitsThatDay: new Map(),
      },
    );
    expect(full.score).toBe(100);
    expect(full.reasons.map((r) => r.code)).toEqual([
      "preferred",
      "continuity",
      "rating",
      "experience",
      "documents",
      "workload",
    ]);
    const empty = scoreProfessional(
      pro("b", { rating: 1, review_count: 1000 }),
      {
        ...none,
        visitsThatDay: new Map([["b", 4]]),
      },
    );
    expect(empty.score).toBe(0);
    expect(empty.reasons).toEqual([]);
  });

  it("does not let one 5-star review beat a long, good record", () => {
    const one = scoreProfessional(
      pro("a", { rating: 5, review_count: 1 }),
      none,
    );
    const many = scoreProfessional(
      pro("b", { rating: 4.6, review_count: 40 }),
      none,
    );
    expect(many.score).toBeGreaterThan(one.score);
  });

  it("puts the patient's choice and earlier carers first, and prefers a lighter day", () => {
    const list = [pro("a", { experience_years: 10 }), pro("b"), pro("c")];
    const ranked = rankProfessionals(list, {
      preferredProviderId: "c",
      previousCarers: new Set(["b"]),
      visitsThatDay: new Map([["a", 4]]),
    });
    expect(ranked.map((s) => s.id)).toEqual(["c", "b", "a"]);
  });

  it("keeps a stable order on ties and handles an empty list", () => {
    const ranked = rankProfessionals(
      [
        pro("z"),
        pro("y", { experience_years: 2 }),
        pro("x", { experience_years: 2 }),
      ],
      none,
    );
    expect(ranked.map((s) => s.id)).toEqual(["x", "y", "z"]);
    expect(rankProfessionals([], none)).toEqual([]);
  });

  it("records the top suggestion in the assignment note so an override is visible", () => {
    const [top] = rankProfessionals([pro("a", { experience_years: 4 })], none);
    expect(assignmentNote(top)).toBe(
      `Eligibility and availability reviewed. Top suggestion: Pro a (${top.score}/100).`,
    );
    expect(assignmentNote(undefined)).toBe(
      "Eligibility and availability reviewed",
    );
  });

  it("counts the visit's day in the service timezone", () => {
    expect(dayIn("2026-12-08T20:30:00Z", "Asia/Karachi")).toBe("2026-12-09");
    expect(dayIn("2026-12-08T18:00:00Z", "Asia/Karachi")).toBe("2026-12-08");
  });
});
