import "server-only";
import { sendNotification } from "web-push";
import type { OutgoingPush, PushOutcome } from "./deliver";

/** Push is on only when the VAPID keys are configured (NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY). */
export function pushConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return !!env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && !!env.VAPID_PRIVATE_KEY;
}

export async function sendWebPush(push: OutgoingPush): Promise<PushOutcome> {
  try {
    await sendNotification(
      { endpoint: push.endpoint, keys: push.keys },
      JSON.stringify(push.payload),
      {
        TTL: 24 * 3600,
        urgency: "normal",
        vapidDetails: {
          subject:
            "mailto:" + (process.env.GMAIL_USER || "careathome362@gmail.com"),
          publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
          privateKey: process.env.VAPID_PRIVATE_KEY!,
        },
      },
    );
    return "sent";
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    // 404/410: the browser unsubscribed or the device is gone.
    return status === 404 || status === 410 ? "gone" : "failed";
  }
}
