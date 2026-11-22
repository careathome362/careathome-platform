import { authenticationPool } from "@/lib/database/auth-server";
import { runDailyJob } from "@/modules/verification/daily-job";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Daily at 08:00 Karachi time (vercel.json): document expiry reminders. */
export async function GET(request: Request) {
  const result = await runDailyJob(
    request.headers.get("authorization"),
    process.env.CRON_SECRET,
    async () => {
      const { rows } = await authenticationPool().query(
        "select private.verification_reminders() as sent",
      );
      return Number(rows[0]?.sent ?? 0);
    },
  );
  return Response.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
}
