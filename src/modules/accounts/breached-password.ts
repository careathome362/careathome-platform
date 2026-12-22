import "server-only";
import { createHash } from "node:crypto";

/**
 * Refuse passwords that appear in known data breaches (OWASP ASVS 6.2.12, NIST SP 800-63B 3.1.1.2),
 * using the Have I Been Pwned "range" service with k-anonymity: only the first 5 characters of the
 * password's SHA-1 hash leave the server, never the password or the full hash. Padding hides the
 * answer's size. Used for sign-up, password change and password recovery.
 *
 * If the service cannot be reached in 3 seconds the password is allowed (and the miss is logged), so an
 * outside outage never stops people signing up. Off when PASSWORD_BREACH_CHECK=off, and in local copies
 * without internet unless PASSWORD_BREACH_CHECK=on.
 */
export const breachedPasswordMessage =
  "This password has appeared in a data breach somewhere on the internet, so attackers try it first. Please choose a different one.";

export function breachCheckEnabled(
  env: Record<string, string | undefined> = process.env,
) {
  if (env.PASSWORD_BREACH_CHECK === "off") return false;
  return Boolean(env.VERCEL) || env.PASSWORD_BREACH_CHECK === "on";
}

/** The count for one hash suffix in a range answer ("SUFFIX:COUNT" lines). Exported for tests. */
export function breachCount(rangeBody: string, suffix: string) {
  const wanted = suffix.toUpperCase() + ":";
  for (const line of rangeBody.split(/\r?\n/)) {
    if (line.toUpperCase().startsWith(wanted)) {
      const count = Number(line.slice(wanted.length).trim());
      return Number.isSafeInteger(count) && count > 0 ? count : 0;
    }
  }
  return 0;
}

export async function passwordBreached(
  password: string,
  fetcher: typeof fetch = fetch,
) {
  if (!breachCheckEnabled()) return false;
  const hash = createHash("sha1").update(password, "utf8").digest("hex");
  const prefix = hash.slice(0, 5).toUpperCase();
  try {
    const response = await fetcher(
      "https://api.pwnedpasswords.com/range/" + prefix,
      {
        headers: { "Add-Padding": "true", "User-Agent": "CareAtHome" },
        cache: "no-store",
        signal: AbortSignal.timeout(3000),
      },
    );
    if (!response.ok) throw new Error("status " + response.status);
    return breachCount(await response.text(), hash.slice(5)) > 0;
  } catch {
    console.error(JSON.stringify({ event: "password_breach_check_skipped" }));
    return false;
  }
}
