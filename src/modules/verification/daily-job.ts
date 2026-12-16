import { timingSafeEqual } from "node:crypto";

/** Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`; compared in constant time. */
export function cronAuthorized(header: string | null, secret: string): boolean {
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Runs the daily job only with a configured secret of at least 16 characters and a matching header. */
export async function runDailyJob(
  header: string | null,
  secret: string | undefined,
  run: () => Promise<number | Record<string, number>>,
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!secret || secret.length < 16)
    return { status: 503, body: { error: "Daily job not configured" } };
  if (!cronAuthorized(header, secret))
    return { status: 401, body: { error: "Not permitted" } };
  try {
    const result = await run();
    return {
      status: 200,
      body: typeof result === "number" ? { reminders: result } : result,
    };
  } catch {
    return { status: 500, body: { error: "Daily job failed" } };
  }
}
