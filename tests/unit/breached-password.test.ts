import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  breachCheckEnabled,
  breachCount,
  passwordBreached,
} from "@/modules/accounts/breached-password";

// SHA-1("password") = 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
const suffix = "1E4C9B93F3F0682250B6CF8331B7EE68FD8";

describe("breached password check (ASVS 6.2.12)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("reads the count for the matching suffix only", () => {
    const body = `0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n${suffix}:9659365\r\nFFFF:0`;
    expect(breachCount(body, suffix.toLowerCase())).toBe(9659365);
    expect(breachCount(body, "ABCDEF")).toBe(0);
    expect(breachCount(`${suffix}:0`, suffix)).toBe(0); // padding lines
  });

  it("is on for Vercel and can be switched off", () => {
    expect(breachCheckEnabled({})).toBe(false);
    expect(breachCheckEnabled({ VERCEL: "1" })).toBe(true);
    expect(
      breachCheckEnabled({ VERCEL: "1", PASSWORD_BREACH_CHECK: "off" }),
    ).toBe(false);
    expect(breachCheckEnabled({ PASSWORD_BREACH_CHECK: "on" })).toBe(true);
  });

  it("sends only the 5-character hash prefix and refuses a breached password", async () => {
    vi.stubEnv("PASSWORD_BREACH_CHECK", "on");
    const fetcher = vi.fn(
      async () => new Response(`${suffix}:42\nAAAA:1`, { status: 200 }),
    );
    expect(await passwordBreached("password", fetcher as typeof fetch)).toBe(
      true,
    );
    const [url] = fetcher.mock.calls[0] as unknown as [string];
    expect(url).toBe("https://api.pwnedpasswords.com/range/5BAA6");
    expect(url.endsWith("/range/5BAA6")).toBe(true); // nothing else about the password
  });

  it("allows the password when the service is down", async () => {
    vi.stubEnv("PASSWORD_BREACH_CHECK", "on");
    const fetcher = vi.fn(async () => {
      throw new Error("offline");
    });
    expect(
      await passwordBreached("correct horse battery", fetcher as typeof fetch),
    ).toBe(false);
  });
});
