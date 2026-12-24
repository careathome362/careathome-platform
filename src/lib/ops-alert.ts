import "server-only";
import nodemailer from "nodemailer";

/**
 * Error alerts by email (docs/MONITORING.md). Free, no outside service, and it never touches the
 * database, so an alert still goes out when the database is the thing that failed, and quiet periods
 * never wake Neon. Off until ALERT_EMAIL is set. Uses the same sender as account email
 * (EMAIL_DELIVERY gmail or resend).
 *
 * The alert carries no personal or clinical data: only what failed (a fixed kind), the error's
 * digest, the route type and the time. The digest matches the line in Vercel's logs.
 *
 * Each server instance sends at most one alert per 15 minutes and 12 a day, and counts what it held
 * back, so a burst of errors (or someone sending fake browser reports) cannot flood the inbox.
 */
export type AlertKind =
  | "server_error"
  | "browser_error"
  | "daily_job_failed"
  | "database_unreachable"
  | "sms_paused";

const QUIET_MS = 15 * 60 * 1000;
const DAILY_CAP = 12;
const state = { last: 0, day: "", sentToday: 0, held: 0 };

export function alertEmail() {
  const value = process.env.ALERT_EMAIL?.trim() ?? "";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? value : null;
}

/** Decide whether this instance may send now. Exported for tests. */
export function takeAlertSlot(now = Date.now(), s = state) {
  const day = new Date(now).toISOString().slice(0, 10);
  if (s.day !== day) {
    s.day = day;
    s.sentToday = 0;
  }
  if (now - s.last < QUIET_MS || s.sentToday >= DAILY_CAP) {
    s.held += 1;
    return null;
  }
  const held = s.held;
  s.last = now;
  s.sentToday += 1;
  s.held = 0;
  return { held };
}

const titles: Record<AlertKind, string> = {
  server_error: "A page or action failed on the server",
  browser_error: "A screen failed to load on someone's phone or computer",
  daily_job_failed: "The daily job (reminders and emails) failed",
  database_unreachable: "The database could not be reached",
  sms_paused:
    "SMS codes were paused after 3 failed sends in a row (people are offered email codes instead)",
};

export function alertText(
  kind: AlertKind,
  details: Record<string, string>,
  held: number,
  at = new Date(),
) {
  const lines = [
    titles[kind] + ".",
    "",
    "Time (UTC): " + at.toISOString(),
    ...Object.entries(details).map(([k, v]) => `${k}: ${v}`),
  ];
  if (held)
    lines.push(
      "",
      `${held} more alert(s) were held back since the last email to avoid flooding your inbox.`,
    );
  lines.push(
    "",
    "What to do: open Vercel → the project → Logs, and search for the digest above. " +
      "If people cannot use the app, follow docs/MONITORING.md. " +
      "This email has no patient details by design.",
  );
  return lines.join("\n");
}

async function deliver(subject: string, text: string, to: string) {
  if (
    process.env.EMAIL_DELIVERY === "gmail" &&
    process.env.GMAIL_USER &&
    process.env.GMAIL_APP_PASSWORD
  ) {
    const transport = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD.replace(/\s/g, ""),
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    try {
      await transport.sendMail({
        from: { name: "CareAtHome alerts", address: process.env.GMAIL_USER },
        to,
        subject,
        text,
      });
    } finally {
      transport.close();
    }
    return;
  }
  if (
    process.env.EMAIL_DELIVERY === "resend" &&
    process.env.RESEND_API_KEY &&
    process.env.EMAIL_FROM
  ) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [to],
        subject,
        text,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("alert delivery failed");
  }
}

/** Never throws: an alert must not turn one failure into two. */
export async function sendOpsAlert(
  kind: AlertKind,
  details: Record<string, string> = {},
) {
  const to = alertEmail();
  if (!to) return false;
  const slot = takeAlertSlot();
  if (!slot) return false;
  try {
    await deliver(
      "[CareAtHome alert] " + titles[kind],
      alertText(kind, details, slot.held),
      to,
    );
    return true;
  } catch {
    console.error(JSON.stringify({ event: "ops_alert_failed", kind }));
    return false;
  }
}
