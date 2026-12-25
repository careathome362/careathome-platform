import "server-only";
import type { Pool } from "pg";
import { isTestPhone } from "@/lib/phone";
import { sendOpsAlert } from "@/lib/ops-alert";
import { accountEmailMode, sendAccountMail } from "@/modules/accounts/email";
import { openSecret } from "./secret-box";
import { sendWithTextbee, type TextbeeSender } from "./textbee";

type Db = Pick<Pool, "query">;
export type SenderRow = {
  id: string;
  label: string;
  device_id: string | null;
  sim_slot: number | null;
  api_key_encrypted: string;
  role: "active" | "backup" | "off";
};

/** Said to the person whenever an SMS can't go out; the code screen then offers email. */
export const smsUnavailableMessage =
  "We couldn't send an SMS right now. Send the code to your email instead, or try again in a few minutes.";
export class SmsUnavailable extends Error {
  constructor() {
    super(smsUnavailableMessage);
  }
}

/** A sender set in the server's settings (SMS_PROVIDER=textbee), used when none is saved in the app. */
export function envSender(env = process.env): TextbeeSender | null {
  if (env.SMS_PROVIDER !== "textbee" || !env.SMS_API_KEY) return null;
  const slot = Number(env.SMS_SIM_SLOT);
  return {
    apiKey: env.SMS_API_KEY,
    deviceId: env.SMS_DEVICE_ID || null,
    simSlot: Number.isInteger(slot) && slot >= 0 && slot <= 3 ? slot : null,
  };
}

/** Active first, then backup. */
export async function liveSenders(pool: Db) {
  const { rows } = await pool.query<SenderRow>(
    "select id,label,device_id,sim_slot,api_key_encrypted,role from private.sms_senders where role in ('active','backup') order by role='active' desc",
  );
  return rows;
}

/**
 * The mobile number feature as a whole (migration 060). Off: sign-up, sign-in and settings look as they
 * did before phone sign-in, and approvals don't need a number. An administrator turns it on in SMS codes.
 */
export async function phoneSignInOn(pool: Db) {
  const { rows } = await pool.query<{ on: boolean }>(
    "select private.phone_signin_on() as on",
  );
  return rows[0]?.on === true;
}

/** Whether people may pick SMS: switched on, not paused, and a sender exists (or this is a test copy). */
export async function smsOffered(pool: Db) {
  if (!(await phoneSignInOn(pool))) return false;
  const [{ rows }, senders] = await Promise.all([
    pool.query<{ enabled: boolean; paused_at: string | null }>(
      "select enabled,paused_at from private.sms_settings",
    ),
    liveSenders(pool),
  ]);
  const settings = rows[0];
  if (!settings?.enabled || settings.paused_at) return false;
  return (
    senders.length > 0 ||
    envSender() !== null ||
    accountEmailMode() === "development"
  );
}

/**
 * Sends one SMS: through the active sender, then the backup. Test numbers go to the private test
 * inbox. When every sender fails, three times in a row, SMS pauses and the administrator gets an alert.
 */
export async function deliverSms(
  pool: Pool,
  to: string,
  text: string,
  send: typeof sendWithTextbee = sendWithTextbee,
) {
  if (isTestPhone(to)) {
    await sendAccountMail(pool, {
      to: to.slice(1) + "@sms.test",
      subject: "SMS",
      text,
    });
    return;
  }
  const saved = await liveSenders(pool);
  const tries: { id: string | null; sender: TextbeeSender }[] = saved.map(
    (row) => ({
      id: row.id,
      sender: {
        apiKey: openSecret(row.api_key_encrypted),
        deviceId: row.device_id,
        simSlot: row.sim_slot,
      },
    }),
  );
  const fallback = envSender();
  if (!tries.length && fallback) tries.push({ id: null, sender: fallback });
  if (!tries.length) throw new SmsUnavailable();
  for (const attempt of tries) {
    try {
      await send(attempt.sender, to, text);
      await pool.query("select private.sms_record_attempt($1,true)", [
        attempt.id,
      ]);
      await pool.query("select private.sms_record_outcome(true)");
      return;
    } catch (error) {
      await pool.query("select private.sms_record_attempt($1,false,$2)", [
        attempt.id,
        error instanceof Error ? error.message : "Failed",
      ]);
    }
  }
  const paused = await pool.query<{ paused: boolean }>(
    "select private.sms_record_outcome(false) as paused",
  );
  if (paused.rows[0]?.paused)
    await sendOpsAlert("sms_paused", {
      "What to do":
        "Check the sending phone is on, online and has SMS balance, or make another sender active in Settings > SMS.",
    });
  throw new SmsUnavailable();
}
