"use server";
import { z } from "zod";
import { requireAccount } from "@/modules/accounts/session";

const subscription = z.object({
  endpoint: z.url().startsWith("https://").max(1000),
  keys: z.object({
    p256dh: z.string().min(40).max(200),
    auth: z.string().min(10).max(100),
  }),
});

/** Saves this device's push subscription for the signed-in person (SRS FR-076). */
export async function savePushSubscription(
  input: unknown,
): Promise<{ ok: boolean; error?: string }> {
  const parsed = subscription.safeParse(input);
  if (!parsed.success)
    return { ok: false, error: "This browser gave an unusable subscription." };
  const { client } = await requireAccount();
  const { error } = await client.rpc("save_push_subscription", {
    p_endpoint: parsed.data.endpoint,
    p_p256dh: parsed.data.keys.p256dh,
    p_auth: parsed.data.keys.auth,
  });
  return error
    ? { ok: false, error: "Notifications could not be turned on. Try again." }
    : { ok: true };
}

export async function removePushSubscription(
  endpoint: unknown,
): Promise<{ ok: boolean }> {
  const parsed = z.url().max(1000).safeParse(endpoint);
  if (!parsed.success) return { ok: false };
  const { client } = await requireAccount();
  const { error } = await client.rpc("remove_push_subscription", {
    p_endpoint: parsed.data,
  });
  return { ok: !error };
}
