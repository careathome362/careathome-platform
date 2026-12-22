import { authenticationPool } from "@/lib/database/auth-server";
import { getBrand } from "@/lib/brand-server";
import { sendAccountMail } from "@/modules/accounts/email";
import {
  deliverQueuedEmails,
  deliverQueuedPushes,
} from "@/modules/notifications/deliver";
import { pushConfigured, sendWebPush } from "@/modules/notifications/web-push";
import { runDailyJob } from "@/modules/verification/daily-job";
import { sendOpsAlert } from "@/lib/ops-alert";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Daily at 08:00 Karachi time (vercel.json): document expiry reminders, "Upcoming home visit" reminders
 * for the next 24 hours, tidying lapsed open requests, then any notification emails still queued.
 */
export async function GET(request: Request) {
  const result = await runDailyJob(
    request.headers.get("authorization"),
    process.env.CRON_SECRET,
    async () => {
      await getBrand();
      const pool = authenticationPool();
      const count = async (sql: string) =>
        Number((await pool.query(sql)).rows[0]?.n ?? 0);
      const reminders = await count(
        "select private.verification_reminders() as n",
      );
      const visitReminders = await count(
        "select public.enqueue_reminders() as n",
      );
      // Open requests arrive with migration 032; until then there is nothing to tidy.
      const tidyReady = (
        await pool.query(
          "select to_regprocedure('private.tidy_open_requests()') is not null as ok",
        )
      ).rows[0]?.ok;
      const tidied = tidyReady
        ? await count("select private.tidy_open_requests() as n")
        : 0;
      const { sent } = await deliverQueuedEmails(
        pool,
        (mail) => sendAccountMail(pool, mail),
        process.env.APP_ORIGIN ?? "",
      );
      const pushed = pushConfigured()
        ? (await deliverQueuedPushes(pool, sendWebPush)).sent
        : 0;
      // Sign-in throttle counters are only needed for an hour; keep nothing older than a day.
      await pool.query(
        "delete from private.auth_attempts where window_started < now() - interval '1 day'",
      );
      return { reminders, visitReminders, tidied, sent, pushed };
    },
  );
  // A failed run means no reminders or queued emails went out today: tell the team (docs/MONITORING.md).
  if (result.status === 500)
    await sendOpsAlert("daily_job_failed", {
      Next: "Run it again from Vercel → Settings → Cron Jobs → Run, then check the logs.",
    });
  return Response.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
}
