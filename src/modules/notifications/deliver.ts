import type { Pool } from "pg";

export type OutgoingMail = {
  to: string;
  subject: string;
  text: string;
  url?: string;
  lang?: "en" | "ur";
};
type Queued = {
  id: string;
  email: string;
  title: string;
  body: string;
  language: string | null;
  booking_id: string | null;
};

/**
 * Sends one batch of queued notification emails and records each result (a failed send is retried later
 * by the queue's back-off). One bad email never stops the others.
 */
export async function deliverQueuedEmails(
  pool: Pick<Pool, "query">,
  send: (mail: OutgoingMail) => Promise<void>,
  origin: string,
): Promise<{ sent: number; failed: number }> {
  const { rows } = await pool.query<Queued>("select * from public.claim_emails()");
  let sent = 0;
  let failed = 0;
  for (const m of rows) {
    let ok = true;
    try {
      await send({
        to: m.email,
        subject: m.title,
        text: m.body,
        url: origin + (m.booking_id ? "/dashboard/bookings/" + m.booking_id : "/dashboard/notifications"),
        lang: m.language === "ur" ? "ur" : "en",
      });
    } catch {
      ok = false;
    }
    await pool.query("select public.finish_email($1,$2)", [m.id, ok]);
    if (ok) sent++;
    else failed++;
  }
  return { sent, failed };
}
