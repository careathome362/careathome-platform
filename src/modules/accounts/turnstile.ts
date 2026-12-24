import "server-only";

/**
 * Cloudflare Turnstile, the free "are you human" check (docs/PHONE_SIGN_IN.md). It is shown only before
 * an SMS when something looks wrong (many SMS from one network, or half the daily budget used), and only
 * when TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY are set. Normal visitors never see it.
 */
export function turnstileSiteKey(env = process.env) {
  return env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY
    ? env.TURNSTILE_SITE_KEY
    : null;
}

export async function turnstilePassed(
  token: unknown,
  fetchImpl: typeof fetch = fetch,
  env = process.env,
) {
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  try {
    const response = await fetchImpl(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: new URLSearchParams({
          secret: env.TURNSTILE_SECRET_KEY ?? "",
          response: token,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      },
    );
    const result = (await response.json()) as { success?: boolean };
    return result.success === true;
  } catch {
    return false;
  }
}
