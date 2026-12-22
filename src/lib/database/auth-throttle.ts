import { createHmac } from "node:crypto";

export function authenticationBuckets(
  path: string,
  body: Record<string, unknown> | undefined,
  headers: Headers | undefined,
  secret: string,
  hosted: boolean,
) {
  const cookie = headers
    ?.get("cookie")
    ?.split(";")
    .map((value) => value.trim())
    .find((value) =>
      /^(?:__Secure-)?better-auth\.(session_token|two_factor)=/.test(value),
    );
  // Only email authentication endpoints may select an account from the body.
  const passkeyId = (body?.response as { id?: unknown } | undefined)?.id;
  const identity =
    path === "/sign-in/email" ||
    path === "/sign-up/email" ||
    path === "/request-password-reset"
      ? String(body?.email ?? "anonymous")
          .trim()
          .toLowerCase()
      : path === "/passkey/verify-authentication"
        ? "passkey:" + String(passkeyId ?? "anonymous").slice(0, 200)
        : (cookie ?? "anonymous");
  const hash = (value: string) =>
    createHmac("sha256", secret).update(value).digest("hex");
  // window: seconds. Five tries a minute stops fast guessing; 20 an hour per account stops a slow,
  // patient attack on one account (OWASP ASVS 6.3.1). Sign-in also needs the email code or passkey.
  const buckets: { key: string; max: number; window: number }[] = [
    { key: hash(path + ":" + identity), max: 5, window: 60 },
  ];
  // Trust only the platform-provided IP header, not client X-Forwarded-For.
  if (hosted)
    buckets.push({
      key: hash(
        "auth-ip:" + (headers?.get("x-vercel-forwarded-for") ?? "unknown"),
      ),
      max: 60,
      window: 60,
    });
  // Hosted only: local test runs sign the same demo accounts in many times an hour.
  if (hosted && identity !== "anonymous")
    buckets.push({
      key: hash("hour:" + path + ":" + identity),
      max: 20,
      window: 3600,
    });
  return buckets;
}
