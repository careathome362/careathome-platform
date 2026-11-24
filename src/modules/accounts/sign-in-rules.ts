import { createHmac, timingSafeEqual } from "node:crypto";

/** The role a person chose on the create-account page, carried to Google sign-up for 10 minutes. */
export const signupRoleCookieName = "cah_signup_role";
const lifetimeMs = 10 * 60 * 1000;
type Role = { accountType: "patient" | "provider"; profession: "nurse" | "physiotherapist" | null };

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update("signup-role:" + payload).digest("base64url");
}

export function signupRoleCookie(
  role: "patient" | "provider",
  profession: "nurse" | "physiotherapist" | null,
  secret: string,
  now = Date.now(),
): string {
  const payload = [role, profession ?? "", String(now)].join(".");
  return payload + "." + sign(payload, secret);
}

export function readSignupRole(value: string | undefined, secret: string, now = Date.now()): Role | null {
  const parts = value?.split(".") ?? [];
  if (parts.length !== 4) return null;
  const [role, profession, issued, mac] = parts;
  const expected = Buffer.from(sign([role, profession, issued].join("."), secret));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  const age = now - Number(issued);
  if (!Number.isFinite(age) || age < 0 || age > lifetimeMs) return null;
  if (role === "patient" && profession === "") return { accountType: "patient", profession: null };
  if (role === "provider" && (profession === "nurse" || profession === "physiotherapist"))
    return { accountType: "provider", profession };
  return null;
}

/** Google and passkey sign-ins have already verified the person, so they skip the email code. */
export function isVerifiedSignInPath(path: string): boolean {
  return path === "/callback/google" || path === "/passkey/verify-authentication";
}

/**
 * Whether a Google account may join an existing CareAtHome account with the same email. Unconfirmed
 * accounts are not linked (someone may have registered another person's address); administrators never.
 */
export function linkDecision(user: { emailVerified: boolean; role: string }): "link" | "confirm-first" | "refuse-admin" {
  if (user.role === "admin") return "refuse-admin";
  return user.emailVerified ? "link" : "confirm-first";
}

/** Google may be disconnected only when the account can still sign in with a password. */
export function mayDisconnectGoogle(providerIds: string[]): boolean {
  return providerIds.includes("credential");
}
