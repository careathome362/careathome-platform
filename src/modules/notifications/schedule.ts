import "server-only";
import { after } from "next/server";
import { authenticationPool } from "@/lib/database/auth-server";
import { sendAccountMail } from "@/modules/accounts/email";
import { deliverQueuedEmails } from "./deliver";

/** Sends any queued notification emails just after the current response, so nobody waits for email. */
export function scheduleEmailDelivery(): void {
  after(async () => {
    try {
      const pool = authenticationPool();
      await deliverQueuedEmails(pool, (mail) => sendAccountMail(pool, mail), process.env.APP_ORIGIN ?? "");
    } catch {
      // Logged without content; the daily job retries anything left in the queue.
      console.error("Notification email delivery failed.");
    }
  });
}
