import { describe, expect, it } from "vitest";
import {
  formatDemoManifest,
  newDemoPasswords,
  parseDemoManifest,
  // @ts-expect-error Operational script is intentionally executable JavaScript.
} from "../../scripts/demo-manifest.mjs";

describe("synthetic demo account manifest", () => {
  it("generates a different strong password for each role and reads it back", () => {
    const passwords = newDemoPasswords();
    expect(new Set(Object.values(passwords)).size).toBe(3);
    for (const value of Object.values(passwords))
      expect((value as string).length).toBeGreaterThanOrEqual(32);
    const parsed = parseDemoManifest(formatDemoManifest(passwords));
    expect(parsed.shared).toBe(false);
    expect(parsed.passwords).toEqual(passwords);
  });
  it("accepts the older shared-password manifest and reports it for rotation", () => {
    const parsed = parseDemoManifest("DEMO_PASSWORD=synthetic-shared-1234\r\n");
    expect(parsed.shared).toBe(true);
    expect(parsed.passwords.admin).toBe("synthetic-shared-1234");
    expect(parsed.passwords.patient).toBe("synthetic-shared-1234");
  });
  it("refuses missing or short passwords", () => {
    expect(() => parseDemoManifest("")).toThrow(
      "Invalid synthetic account manifest",
    );
    expect(() =>
      parseDemoManifest(
        "DEMO_PATIENT_PASSWORD=short\nDEMO_PROVIDER_PASSWORD=synthetic-provider-1\nDEMO_ADMIN_PASSWORD=synthetic-admin-123",
      ),
    ).toThrow("Invalid synthetic account manifest");
  });
});
