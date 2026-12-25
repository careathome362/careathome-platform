"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { authenticationPool } from "@/lib/database/auth-server";
import { securitySession } from "@/modules/accounts/security";
import { consumeOtp } from "@/modules/accounts/otp";
import type { SecurityState } from "@/modules/accounts/security-actions";
import { normalizePhone } from "@/lib/phone";
import { sealSecret, openSecret } from "./secret-box";
import { sendWithTextbee } from "./textbee";

/**
 * Administrators: Settings > SMS (docs/PHONE_SIGN_IN.md). Fast changes (make a sender active or backup,
 * SMS on or off) need the password only, so a broken SIM can be swapped in seconds. Adding or changing a
 * sender's key and the daily limit also need an email code. The database audits every change.
 */
const known = [
  "Daily limit must be between 1 and 10000",
  "Enter the API key",
  "Sender not found",
  "Not permitted",
  "Sign in again to continue",
  "Check your current password and try again",
  "Check your current password, or wait a minute before retrying",
  "Verify two-step security before continuing",
  "Enter the six-digit code before continuing.",
  "Code is incorrect, expired or already used. Request a new code if needed.",
];
function problem(error: unknown): SecurityState {
  const message = error instanceof Error ? error.message : "";
  if (known.includes(message)) return { error: message };
  if (/sms_one_role|duplicate key/.test(message))
    return { error: "Another sender already has that role. Try again." };
  if (/violates check constraint/.test(message))
    return {
      error:
        "Check the sender details: name 2–60 letters, device ID letters and numbers.",
    };
  return { error: "That change couldn't be saved. Please try again." };
}
const done = (message: string): SecurityState => {
  revalidatePath("/dashboard/sms");
  return { message };
};

export async function saveSmsLimit(
  _state: SecurityState,
  form: FormData,
): Promise<SecurityState> {
  try {
    const cap = z.coerce
      .number()
      .int()
      .min(1)
      .max(10000)
      .parse(form.get("p_daily_cap"));
    const session = await securitySession(
      String(form.get("current_password") ?? ""),
      true,
    );
    await consumeOtp(
      form,
      session.user.email.toLowerCase(),
      "sms-settings",
      session.session.id,
    );
    await authenticationPool().query(
      "select private.sms_save_settings($1,$2,$3)",
      [session.session.id, form.get("p_enabled") === "true", cap],
    );
    return done("Daily SMS limit saved.");
  } catch (error) {
    if (error instanceof z.ZodError)
      return { error: "Daily limit must be between 1 and 10000" };
    return problem(error);
  }
}

export async function switchSms(
  _state: SecurityState,
  form: FormData,
): Promise<SecurityState> {
  try {
    const session = await securitySession(
      String(form.get("current_password") ?? ""),
      true,
    );
    const pool = authenticationPool();
    const current = await pool.query<{ daily_cap: number }>(
      "select daily_cap from private.sms_settings",
    );
    const on = form.get("enabled") === "true";
    await pool.query("select private.sms_save_settings($1,$2,$3)", [
      session.session.id,
      on,
      current.rows[0]?.daily_cap ?? 300,
    ]);
    return done(
      on
        ? "SMS codes are on."
        : "SMS codes are off. Everyone gets codes by email.",
    );
  } catch (error) {
    return problem(error);
  }
}

export async function saveSmsSender(
  _state: SecurityState,
  form: FormData,
): Promise<SecurityState> {
  try {
    const id = z
      .uuid()
      .optional()
      .parse(form.get("p_id") || undefined);
    const label = z.string().trim().min(2).max(60).parse(form.get("p_label"));
    const device = z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{0,100}$/)
      .parse(form.get("p_device") ?? "");
    const slotText = String(form.get("p_slot") ?? "");
    const slot =
      slotText === ""
        ? null
        : z.coerce.number().int().min(0).max(3).parse(slotText);
    const key = String(form.get("p_key") ?? "").trim();
    if (key && (key.length < 10 || key.length > 500))
      return {
        error: "Check the API key: copy it again from the textbee app.",
      };
    const session = await securitySession(
      String(form.get("current_password") ?? ""),
      true,
    );
    await consumeOtp(
      form,
      session.user.email.toLowerCase(),
      "sms-sender",
      session.session.id,
    );
    await authenticationPool().query(
      "select private.sms_save_sender($1,$2,$3,$4,$5::smallint,$6)",
      [
        session.session.id,
        id ?? null,
        label,
        device,
        slot,
        key ? sealSecret(key) : null,
      ],
    );
    return done(
      id ? "Sender updated." : "Sender added. Make it active or backup below.",
    );
  } catch (error) {
    if (error instanceof z.ZodError)
      return {
        error:
          "Check the sender details: name 2–60 letters, device ID letters and numbers, SIM slot 0–3.",
      };
    return problem(error);
  }
}

export async function setSmsSenderRole(
  _state: SecurityState,
  form: FormData,
): Promise<SecurityState> {
  try {
    const id = z.uuid().parse(form.get("id"));
    const role = z
      .enum(["active", "backup", "off", "delete"])
      .parse(form.get("role"));
    const session = await securitySession(
      String(form.get("current_password") ?? ""),
      true,
    );
    if (role === "delete") {
      await authenticationPool().query(
        "select private.sms_delete_sender($1,$2)",
        [session.session.id, id],
      );
      return done("Sender deleted.");
    }
    await authenticationPool().query("select private.sms_set_role($1,$2,$3)", [
      session.session.id,
      id,
      role,
    ]);
    return done(
      role === "active"
        ? "This sender now sends all SMS codes."
        : role === "backup"
          ? "This sender is now the backup."
          : "This sender is off.",
    );
  } catch (error) {
    if (error instanceof z.ZodError) return { error: "Not permitted" };
    return problem(error);
  }
}

/** Turns the whole mobile number feature on or off for everyone (migration 060). Password only. */
export async function switchPhoneSignIn(
  _state: SecurityState,
  form: FormData,
): Promise<SecurityState> {
  try {
    const session = await securitySession(
      String(form.get("current_password") ?? ""),
      true,
    );
    const on = form.get("on") === "true";
    await authenticationPool().query(
      "select private.sms_set_phone_signin($1,$2)",
      [session.session.id, on],
    );
    revalidatePath("/", "layout");
    return done(
      on
        ? "Mobile number sign-in is on. People see the mobile field and can pick SMS codes."
        : "Mobile number sign-in is off. Sign-up and sign-in are email only, as before.",
    );
  } catch (error) {
    return problem(error);
  }
}

/** Sends one test SMS through a chosen sender, to a number the administrator types. */
export async function testSmsSender(
  _state: SecurityState,
  form: FormData,
): Promise<SecurityState> {
  try {
    const id = z.uuid().parse(form.get("id"));
    const to = normalizePhone(String(form.get("to") ?? ""));
    if (!to)
      return {
        error: "Enter a Pakistani mobile number, for example 0300 1234567.",
      };
    await securitySession(String(form.get("current_password") ?? ""), true);
    const pool = authenticationPool();
    const row = (
      await pool.query<{
        device_id: string | null;
        sim_slot: number | null;
        api_key_encrypted: string;
      }>(
        "select device_id,sim_slot,api_key_encrypted from private.sms_senders where id=$1",
        [id],
      )
    ).rows[0];
    if (!row) return { error: "Sender not found" };
    try {
      await sendWithTextbee(
        {
          apiKey: openSecret(row.api_key_encrypted),
          deviceId: row.device_id,
          simSlot: row.sim_slot,
        },
        to,
        "CareAtHome: test message from Settings > SMS. If you got this, the sender works.",
      );
    } catch (error) {
      await pool.query("select private.sms_record_attempt($1,false,$2)", [
        id,
        error instanceof Error ? error.message : "Failed",
      ]);
      return {
        error:
          "The test SMS failed: " +
          (error instanceof Error
            ? error.message
            : "no answer from the phone") +
          ". Check the phone is on, online and has SMS balance.",
      };
    }
    await pool.query("select private.sms_record_attempt($1,true)", [id]);
    return done(
      "Test SMS handed to the phone. It should arrive within a minute.",
    );
  } catch (error) {
    if (error instanceof z.ZodError) return { error: "Not permitted" };
    return problem(error);
  }
}
