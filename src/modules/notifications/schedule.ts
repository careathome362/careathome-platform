import "server-only";
import { after } from "next/server";
import { authenticationPool } from "@/lib/database/auth-server";
import { getBrand } from "@/lib/brand-server";
import { sendAccountMail } from "@/modules/accounts/email";
import { deliverQueuedEmails, deliverQueuedPushes } from "./deliver";
import { pushConfigured, sendWebPush } from "./web-push";

/** Sends any queued notification emails and pushes just after the current response, so nobody waits. */
export function scheduleEmailDelivery(): void {
  after(async () => {
    await getBrand();
    const pool = authenticationPool();
    try {
      await deliverQueuedEmails(
        pool,
        (mail) => sendAccountMail(pool, mail),
        process.env.APP_ORIGIN ?? "",
      );
    } catch {
      // Logged without content; the daily job retries anything left in the queue.
      console.error("Notification email delivery failed.");
    }
    if (!pushConfigured()) return;
    try {
      await deliverQueuedPushes(pool, sendWebPush);
    } catch {
      console.error("Push notification delivery failed.");
    }
  });
}
