import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { alertEmail, alertText, takeAlertSlot } from "@/lib/ops-alert";

describe("error alerts (docs/MONITORING.md)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is off without a valid ALERT_EMAIL", () => {
    vi.stubEnv("ALERT_EMAIL", "");
    expect(alertEmail()).toBeNull();
    vi.stubEnv("ALERT_EMAIL", "not an address");
    expect(alertEmail()).toBeNull();
    vi.stubEnv("ALERT_EMAIL", " owner@example.com ");
    expect(alertEmail()).toBe("owner@example.com");
  });

  it("sends at most one alert per 15 minutes and counts the ones held back", () => {
    const s = { last: 0, day: "", sentToday: 0, held: 0 };
    const t = Date.UTC(2026, 11, 19, 10);
    expect(takeAlertSlot(t, s)).toEqual({ held: 0 });
    expect(takeAlertSlot(t + 60_000, s)).toBeNull();
    expect(takeAlertSlot(t + 120_000, s)).toBeNull();
    expect(takeAlertSlot(t + 15 * 60_000, s)).toEqual({ held: 2 });
  });

  it("stops at 12 alerts a day and starts again the next day", () => {
    const s = { last: 0, day: "", sentToday: 0, held: 0 };
    const start = Date.UTC(2026, 11, 19, 0, 0);
    let sent = 0;
    for (let i = 0; i < 40; i++)
      if (takeAlertSlot(start + i * 16 * 60_000, s)) sent++;
    expect(sent).toBe(12);
    expect(takeAlertSlot(Date.UTC(2026, 11, 20, 0, 1), s)).not.toBeNull();
  });

  it("writes only fixed facts, never personal data", () => {
    const text = alertText(
      "server_error",
      { Digest: "123abc", "Route type": "render" },
      3,
      new Date(Date.UTC(2026, 11, 19, 10)),
    );
    expect(text).toContain("A page or action failed on the server.");
    expect(text).toContain("Digest: 123abc");
    expect(text).toContain("2026-12-19T10:00:00.000Z");
    expect(text).toContain("3 more alert(s)");
    expect(text).toContain("no patient details");
  });
});
