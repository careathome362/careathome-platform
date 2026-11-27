import { describe, expect, it } from "vitest";
import {
  isVerifiedSignInPath,
  linkDecision,
  readSignupRole,
  signupRoleCookie,
} from "../../src/modules/accounts/sign-in-rules";

const secret = "a".repeat(96);
const now = Date.UTC(2026, 10, 24, 12);

describe("the role chosen before Google sign-up", () => {
  it("round-trips a patient and a professional", () => {
    expect(readSignupRole(signupRoleCookie("patient", null, secret, now), secret, now + 60000)).toEqual({
      accountType: "patient",
      profession: null,
    });
    expect(readSignupRole(signupRoleCookie("provider", "nurse", secret, now), secret, now)).toEqual({
      accountType: "provider",
      profession: "nurse",
    });
  });
  it("refuses tampered, expired, missing or invalid values", () => {
    const value = signupRoleCookie("patient", null, secret, now);
    expect(readSignupRole(value.replace("patient", "provider"), secret, now)).toBeNull();
    expect(readSignupRole(value, "b".repeat(96), now)).toBeNull();
    expect(readSignupRole(value, secret, now + 11 * 60000)).toBeNull();
    expect(readSignupRole(undefined, secret, now)).toBeNull();
    expect(readSignupRole("garbage", secret, now)).toBeNull();
    // A professional must say which profession; "admin" is never a choice.
    expect(readSignupRole(signupRoleCookie("provider", null, secret, now), secret, now)).toBeNull();
    expect(
      readSignupRole(signupRoleCookie("admin" as "patient", null, secret, now), secret, now),
    ).toBeNull();
  });
});

describe("which sign-ins skip the email code", () => {
  it("Google and passkey sign-ins are already verified; email and password is not", () => {
    expect(isVerifiedSignInPath("/callback/google")).toBe(true);
    expect(isVerifiedSignInPath("/passkey/verify-authentication")).toBe(true);
    expect(isVerifiedSignInPath("/sign-in/email")).toBe(false);
    expect(isVerifiedSignInPath("/sign-up/email")).toBe(false);
    expect(isVerifiedSignInPath("/callback/facebook")).toBe(false);
  });
});

describe("linking Google to an existing account", () => {
  it("links only confirmed patient and professional accounts", () => {
    expect(linkDecision({ emailVerified: true, role: "patient" })).toBe("link");
    expect(linkDecision({ emailVerified: true, role: "provider" })).toBe("link");
    expect(linkDecision({ emailVerified: false, role: "patient" })).toBe("confirm-first");
    expect(linkDecision({ emailVerified: true, role: "admin" })).toBe("refuse-admin");
    expect(linkDecision({ emailVerified: false, role: "admin" })).toBe("refuse-admin");
  });
});

describe("disconnecting Google", async () => {
  const { mayDisconnectGoogle } = await import("../../src/modules/accounts/sign-in-rules");
  it("is refused when Google is the only way in", () => {
    expect(mayDisconnectGoogle(["google"])).toBe(false);
    expect(mayDisconnectGoogle(["google", "credential"])).toBe(true);
    expect(mayDisconnectGoogle([])).toBe(false);
  });
});

describe("security review fixes (24 November)", async () => {
  const { passkeyRegistrationBlock, verifiedSignInBlock, mayCreateFromGoogle } = await import(
    "../../src/modules/accounts/sign-in-rules"
  );
  const now = Date.UTC(2026, 10, 24, 15);
  const fresh = new Date(now - 60000).toISOString();
  it("adds a fingerprint only from a fully verified, fresh, non-administrator session", () => {
    expect(passkeyRegistrationBlock({ emailOtpVerified: true, role: "patient", createdAt: fresh }, now)).toBeNull();
    // Password typed but the email code not yet entered: refused.
    expect(passkeyRegistrationBlock({ emailOtpVerified: false, role: "patient", createdAt: fresh }, now)).toBe("verify-first");
    expect(passkeyRegistrationBlock({ emailOtpVerified: true, role: "admin", createdAt: fresh }, now)).toBe("admin");
    expect(
      passkeyRegistrationBlock({ emailOtpVerified: true, role: "provider", createdAt: new Date(now - 11 * 60000).toISOString() }, now),
    ).toBe("stale");
  });
  it("never lets Google or a fingerprint skip an administrator's checks or a person's authenticator app", () => {
    expect(verifiedSignInBlock({ path: "/callback/google", role: "patient", twoFactorEnabled: false })).toBeNull();
    expect(verifiedSignInBlock({ path: "/callback/google", role: "admin", twoFactorEnabled: false })).toBe("admin");
    expect(verifiedSignInBlock({ path: "/callback/google", role: "provider", twoFactorEnabled: true })).toBe("authenticator");
    // A passkey is itself a strong second factor.
    expect(verifiedSignInBlock({ path: "/passkey/verify-authentication", role: "provider", twoFactorEnabled: true })).toBeNull();
    expect(verifiedSignInBlock({ path: "/passkey/verify-authentication", role: "admin", twoFactorEnabled: true })).toBe("admin");
  });
  it("creates accounts only from Google emails that Google has verified", () => {
    expect(mayCreateFromGoogle(true)).toBe(true);
    expect(mayCreateFromGoogle(false)).toBe(false);
  });
});
