/**
 * textbee (https://textbee.dev): an Android phone with a SIM sends the SMS for us. The server asks
 * textbee's API, textbee pushes the message to the phone, and the phone sends it from its SIM.
 */
export type TextbeeSender = {
  apiKey: string;
  deviceId?: string | null;
  simSlot?: number | null;
};
const base = () =>
  (process.env.TEXTBEE_API_URL ?? "https://api.textbee.dev/api/v1").replace(
    /\/$/,
    "",
  );

export async function sendWithTextbee(
  sender: TextbeeSender,
  to: string,
  message: string,
  fetchImpl: typeof fetch = fetch,
) {
  const path = sender.deviceId
    ? `/gateway/devices/${encodeURIComponent(sender.deviceId)}/send-sms`
    : "/gateway/send-sms";
  const response = await fetchImpl(base() + path, {
    method: "POST",
    headers: { "x-api-key": sender.apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      recipients: [to],
      message,
      ...(sender.simSlot == null ? {} : { simSlotIndex: sender.simSlot }),
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    // Plan limits (429), a disabled phone or a wrong key: say which, without echoing the reply.
    throw new Error(
      response.status === 401 || response.status === 403
        ? "The SMS key was refused"
        : response.status === 429
          ? "The SMS plan limit is used up"
          : `The SMS service answered ${response.status}`,
    );
  }
}

/** When the phone last checked in with textbee, for the administrator's "online" badge. */
export async function textbeeLastSeen(
  sender: TextbeeSender,
  fetchImpl: typeof fetch = fetch,
): Promise<Date | null> {
  if (!sender.deviceId) return null;
  try {
    const response = await fetchImpl(
      `${base()}/gateway/devices/${encodeURIComponent(sender.deviceId)}`,
      {
        headers: { "x-api-key": sender.apiKey },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!response.ok) return null;
    const body = (await response.json()) as {
      data?: { lastHeartbeat?: string };
    };
    const seen = body.data?.lastHeartbeat
      ? new Date(body.data.lastHeartbeat)
      : null;
    return seen && !Number.isNaN(seen.getTime()) ? seen : null;
  } catch {
    return null;
  }
}
