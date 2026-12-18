import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("email code purposes", () => {
  it("every purpose the app asks a code for is allowed by the database", () => {
    const dir = join(__dirname, "../../database/migrations");
    const latest = readdirSync(dir)
      .filter((f) => f.endsWith(".sql"))
      .sort()
      .map((f) => readFileSync(join(dir, f), "utf8"))
      .filter((sql) => sql.includes("p_purpose not in"))
      .at(-1)!;
    const list = latest.match(/p_purpose not in \(([^)]*)\)/)![1];
    const allowed = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    // otp.ts is server-only, so read its purpose names from the source.
    const source = readFileSync(
      join(__dirname, "../../src/modules/accounts/otp.ts"),
      "utf8",
    );
    const block = source.slice(
      source.indexOf("export const otpPurposes = {"),
      source.indexOf("} as const;"),
    );
    const purposes = [...block.matchAll(/^ {2}"?([a-z-]+)"?: \[/gm)].map(
      (m) => m[1],
    );
    expect(purposes).toContain("commission");
    for (const purpose of purposes) expect(allowed, purpose).toContain(purpose);
  });
});
