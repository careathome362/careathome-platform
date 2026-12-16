import { describe, expect, it } from "vitest";
import { OFFERS, keptChoice } from "../../src/modules/bookings/choice";

const list = (...ids: string[]) => ids.map((id) => ({ id }));

describe("which professional choice survives a refresh of the free professionals", () => {
  it("keeps an early 'Let the care team choose' when the list arrives", () => {
    expect(keptChoice(list("p1"), "", { mode: "single", picked: true })).toBe(
      "",
    );
  });
  it("starts with offers for one visit and the care team for a course", () => {
    expect(keptChoice(list("p1"), "", { mode: "single", picked: false })).toBe(
      OFFERS,
    );
    expect(keptChoice(list("p1"), "", { mode: "course", picked: false })).toBe(
      "",
    );
    expect(
      keptChoice(list("p1"), OFFERS, { mode: "course", picked: true }),
    ).toBe("");
  });
  it("moves to the preferred professional once listed, unless the person already chose", () => {
    expect(
      keptChoice(list("p1"), "", {
        mode: "single",
        preferred: "p1",
        picked: false,
      }),
    ).toBe("p1");
    expect(
      keptChoice(list("p1"), "", {
        mode: "single",
        preferred: "p1",
        picked: true,
      }),
    ).toBe("");
    expect(
      keptChoice(list("p2"), "", {
        mode: "single",
        preferred: "p1",
        picked: false,
      }),
    ).toBe(OFFERS);
  });
  it("keeps a listed professional and drops one who is no longer free", () => {
    expect(
      keptChoice(list("p1", "p2"), "p2", { mode: "single", picked: true }),
    ).toBe("p2");
    expect(keptChoice(list("p2"), "p1", { mode: "single", picked: true })).toBe(
      OFFERS,
    );
    expect(keptChoice([], OFFERS, { mode: "single", picked: true })).toBe(
      OFFERS,
    );
  });
});
