import { describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  turnstilePassed,
  turnstileSiteKey,
} from "../../src/modules/accounts/turnstile";

describe("bot check (Turnstile)", () => {
  it("is used only when both keys are set", () => {
    expect(turnstileSiteKey({} as NodeJS.ProcessEnv)).toBeNull();
    expect(
      turnstileSiteKey({
        TURNSTILE_SITE_KEY: "s",
      } as unknown as NodeJS.ProcessEnv),
    ).toBeNull();
    expect(
      turnstileSiteKey({
        TURNSTILE_SITE_KEY: "s",
        TURNSTILE_SECRET_KEY: "x",
      } as unknown as NodeJS.ProcessEnv),
    ).toBe("s");
  });
  it("passes only on Cloudflare's success, and fails closed on errors", async () => {
    const env = { TURNSTILE_SECRET_KEY: "x" } as unknown as NodeJS.ProcessEnv;
    expect(
      await turnstilePassed(
        "t",
        (async () => Response.json({ success: true })) as typeof fetch,
        env,
      ),
    ).toBe(true);
    expect(
      await turnstilePassed(
        "t",
        (async () => Response.json({ success: false })) as typeof fetch,
        env,
      ),
    ).toBe(false);
    expect(await turnstilePassed("", undefined, env)).toBe(false);
    expect(
      await turnstilePassed(
        "t",
        (async () => {
          throw new Error("down");
        }) as typeof fetch,
        env,
      ),
    ).toBe(false);
  });
});
