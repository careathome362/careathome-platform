import { describe, expect, it } from "vitest";
import { fill } from "../../src/i18n/translate";
import { i18n } from "../../src/i18n/dictionary";
import { en } from "../../src/i18n/messages/en";

describe("the app's wording", () => {
  it("fills placeholders and leaves unknown ones as written", () => {
    expect(
      fill("Hello {name}, {count} visits", { name: "Ayesha", count: 3 }),
    ).toBe("Hello Ayesha, 3 visits");
    expect(fill("Hello {name}", {})).toBe("Hello {name}");
  });
  it("has a non-empty line for every key", () => {
    for (const [key, line] of Object.entries(en))
      expect(line.trim(), key).not.toBe("");
  });
  it("shows database text as stored", () => {
    expect(i18n.text("Visit update: Confirmed")).toBe(
      "Visit update: Confirmed",
    );
    expect(i18n.text(null)).toBe("");
  });
  it("names statuses and dates", () => {
    expect(i18n.status("Pending Assignment")).toBe("Finding a professional");
    expect(i18n.status("Something else")).toBe("Something else");
    expect(i18n.shortDate("2026-11-22T05:00:00Z")).toBe("22 Nov");
    expect(i18n.dateTime("2026-11-22T05:00:00Z")).toContain("Nov 2026");
  });
});
