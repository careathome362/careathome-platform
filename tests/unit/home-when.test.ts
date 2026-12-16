import { describe, expect, it } from "vitest";
import { directionsUrl, whenLabel } from "../../src/modules/home/when";

const tz = "Asia/Karachi";
// 23 Nov 2026, 18:40 in Karachi (UTC+5).
const now = Date.UTC(2026, 10, 23, 13, 40);
const at = (h: number, m = 0, day = 23) =>
  new Date(Date.UTC(2026, 10, day, h - 5, m)).toISOString();
const hour = 3600000;

describe("when a visit is", () => {
  it("says happening now during the visit", () => {
    expect(whenLabel(at(18), at(19), now, tz, "en-PK").key).toBe("when.now");
  });
  it("counts minutes when it starts within an hour and a half", () => {
    const w = whenLabel(at(19, 1), at(20, 1), now, tz, "en-PK");
    expect(w.key).toBe("when.inMinutes");
    expect(w.params.minutes).toBe(21);
  });
  it("says today, tomorrow, or the date", () => {
    expect(whenLabel(at(22), at(23), now, tz, "en-PK").key).toBe("when.today");
    expect(whenLabel(at(13, 0, 24), at(14, 0, 24), now, tz, "en-PK").key).toBe(
      "when.tomorrow",
    );
    const later = whenLabel(at(11, 0, 29), at(12, 0, 29), now, tz, "en-PK");
    expect(later.key).toBe("when.onDate");
    expect(String(later.params.date)).toMatch(/29/);
  });
  it("uses the service's time zone for today and tomorrow", () => {
    // 23:30 in Karachi is still today there, and in UTC.
    const lateNight = new Date(now + 4 * hour + 50 * 60000).toISOString();
    expect(whenLabel(lateNight, lateNight, now, tz, "en-PK").key).toBe(
      "when.today",
    );
    expect(whenLabel(lateNight, lateNight, now, "UTC", "en-PK").key).toBe(
      "when.today",
    );
  });
  it("gives a maps search for the address", () => {
    expect(directionsUrl("12 Garden Lane", "Peshawar")).toBe(
      "https://www.google.com/maps/search/?api=1&query=12%20Garden%20Lane%2C%20Peshawar%2C%20Pakistan",
    );
  });
});

describe("initials", () => {
  it("skip separators and use the first two words", async () => {
    const { initials } = await import("../../src/lib/format");
    expect(initials("Ayesha · Demo Patient")).toBe("AD");
    expect(initials("Sara Ahmed")).toBe("SA");
    expect(initials("  ")).toBe("");
  });
});
