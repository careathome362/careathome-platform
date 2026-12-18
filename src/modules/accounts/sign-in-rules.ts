import { createHmac, timingSafeEqual } from "node:crypto";

/** The role a person chose on the create-account page, carried to Google sign-up for 10 minutes. */
export const signupRoleCookieName = "cah_signup_role";
const lifetimeMs = 10 * 60 * 1000;
type Role = {
  accountType: "patient" | "provider";
  profession: "nurse" | "physiotherapist" | null;
};

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret)
    .update("signup-role:" + payload)
    .digest("base64url");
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

export function readSignupRole(
  value: string | undefined,
  secret: string,
  now = Date.now(),
): Role | null {
  const parts = value?.split(".") ?? [];
  if (parts.length !== 4) return null;
  const [role, profession, issued, mac] = parts;
  const expected = Buffer.from(
    sign([role, profession, issued].join("."), secret),
  );
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given))
    return null;
  const age = now - Number(issued);
  if (!Number.isFinite(age) || age < 0 || age > lifetimeMs) return null;
  if (role === "patient" && profession === "")
    return { accountType: "patient", profession: null };
  if (
    role === "provider" &&
    (profession === "nurse" || profession === "physiotherapist")
  )
    return { accountType: "provider", profession };
  return null;
}

/** Google and passkey sign-ins have already verified the person, so they skip the email code. */
export function isVerifiedSignInPath(path: string): boolean {
  return (
    path === "/callback/google" || path === "/passkey/verify-authentication"
  );
}

/**
 * Whether a Google account may join an existing CareAtHome account with the same email. Unconfirmed
 * accounts are not linked (someone may have registered another person's address). Administrators may
 * connect Google for their photo only: verifiedSignInBlock still refuses every Google sign-in for them.
 */
export function linkDecision(user: {
  emailVerified: boolean;
  role: string;
}): "link" | "confirm-first" {
  return user.emailVerified ? "link" : "confirm-first";
}

/**
 * The photo to show from a Google ID token: its https picture, or null when Google sends none (the app
 * then shows initials). The token has already been checked by the sign-in library.
 */
export function googlePicture(
  idToken: string | null | undefined,
): string | null {
  try {
    const payload = JSON.parse(
      Buffer.from(String(idToken).split(".")[1], "base64url").toString("utf8"),
    );
    return typeof payload.picture === "string" &&
      payload.picture.startsWith("https://")
      ? payload.picture
      : null;
  } catch {
    return null;
  }
}

/** Google may be disconnected only when the account can still sign in with a password. */
export function mayDisconnectGoogle(providerIds: string[]): boolean {
  return providerIds.includes("credential");
}

/**
 * Adding a fingerprint sign-in needs a session that passed every check (email code included) in the last
 * 10 minutes. Administrators also need their authenticator code in that session, so a passkey is only ever
 * added at the highest level of assurance (supervisor's note: fingerprint sign-in for everyone).
 */
export function passkeyRegistrationBlock(
  session: {
    emailOtpVerified: boolean;
    role: string;
    createdAt: string | Date;
    mfaVerified?: boolean;
  },
  now = Date.now(),
): "verify-first" | "admin" | "stale" | null {
  if (session.role === "admin" && session.mfaVerified !== true) return "admin";
  if (!session.emailOtpVerified) return "verify-first";
  if (now - new Date(session.createdAt).getTime() > 10 * 60 * 1000)
    return "stale";
  return null;
}

/**
 * Google and passkey sign-ins skip the email code. Google never skips an administrator's checks or an
 * authenticator app the person turned on. A passkey may: it is checked with the person's fingerprint,
 * face or screen lock (user verification is required), so it is itself two factors.
 */
export function verifiedSignInBlock(attempt: {
  path: string;
  role: string;
  twoFactorEnabled: boolean;
}): "admin" | "authenticator" | null {
  if (attempt.path === "/passkey/verify-authentication") return null;
  if (attempt.role === "admin") return "admin";
  if (attempt.path === "/callback/google" && attempt.twoFactorEnabled)
    return "authenticator";
  return null;
}

/** New accounts come only from Google emails that Google itself has verified. */
export function mayCreateFromGoogle(emailVerified: boolean): boolean {
  return emailVerified === true;
}
