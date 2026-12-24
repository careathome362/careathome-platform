import { isPhoneOnlyEmail } from "@/lib/phone";
import type { Pool } from "pg";
import { branded } from "../../lib/brand";

export type OutgoingMail = {
  to: string;
  subject: string;
  text: string;
  url?: string;
};
type Queued = {
  id: string;
  email: string;
  title: string;
  body: string;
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
  const { rows } = await pool.query<Queued>(
    "select * from public.claim_emails()",
  );
  let sent = 0;
  let failed = 0;
  for (const m of rows) {
    let ok = true;
    // Accounts with only a mobile number read their notifications in the app; there's no address to email.
    if (isPhoneOnlyEmail(m.email)) {
      await pool.query("select public.finish_email($1,$2)", [m.id, true]);
      continue;
    }
    try {
      await send({
        to: m.email,
        subject: m.title,
        text: m.body,
        url:
          origin +
          (m.booking_id
            ? "/dashboard/bookings/" + m.booking_id
            : "/dashboard/notifications"),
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

export type OutgoingPush = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  /** Title and link only: no care details on a lock screen. */
  payload: { title: string; body: string; url: string };
};
type QueuedPush = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  title: string;
  booking_id: string | null;
};
/** What a push send reports: delivered, failed (retry later), or the device is gone (forget it). */
export type PushOutcome = "sent" | "failed" | "gone";

/** Sends one batch of queued push notifications (SRS FR-076). One bad device never stops the others. */
export async function deliverQueuedPushes(
  pool: Pick<Pool, "query">,
  send: (push: OutgoingPush) => Promise<PushOutcome>,
): Promise<{ sent: number; failed: number; gone: number }> {
  const { rows } = await pool.query<QueuedPush>(
    "select * from public.claim_pushes()",
  );
  const totals = { sent: 0, failed: 0, gone: 0 };
  for (const p of rows) {
    let outcome: PushOutcome;
    try {
      outcome = await send({
        endpoint: p.endpoint,
        keys: { p256dh: p.p256dh, auth: p.auth },
        payload: {
          title: branded(p.title).slice(0, 120),
          body: branded("Open CareAtHome to see the details."),
          url: p.booking_id
            ? "/dashboard/bookings/" + p.booking_id
            : "/dashboard/notifications",
        },
      });
    } catch {
      outcome = "failed";
    }
    await pool.query("select public.finish_push($1,$2,$3)", [
      p.id,
      outcome === "sent",
      outcome === "gone",
    ]);
    totals[outcome]++;
  }
  return totals;
}
