import "server-only";
import { headers } from "next/headers";
import { after } from "next/server";
import { authenticationPool } from "@/lib/database/auth-server";
import { newOtp, otpDigest, operationDigest } from "./otp-crypto";
import { canDeliverAccountEmail, sendAccountMail } from "./email";
import { i18n } from "@/i18n/dictionary";
import type { MessageKey } from "@/i18n/messages/en";
import { isPhoneOnlyEmail, maskPhone } from "@/lib/phone";
import { deliverSms, SmsUnavailable } from "@/modules/sms/send";
import { smsCodeText } from "@/modules/sms/message";
import { brand } from "@/lib/brand";

export const otpPurposes = {
  login: [],
  recover: ["email", "new_password"],
  password: ["new_password"],
  email: ["email"],
  admin: ["email"],
  "email-confirm": ["token"],
  "invite-accept": ["token", "name", "new_password", "existing"],
  "revoke-link": ["id"],
  sessions: ["id"],
  "mfa-enroll": [],
  "mfa-disable": [],
  "mfa-backup": [],
  settings: [
    "p_timezone",
    "p_currency",
    "p_buffer",
    "p_cutoff",
    "p_expiry",
    "p_mfa",
    "p_window",
    "p_lead",
  ],
  commission: ["p_percent", "p_starts_at", "p_reason"],
  // CareAtHome's own accounts, where professionals send commission (migration 055).
  "owner-account": [
    "p_id",
    "p_kind",
    "p_title",
    "p_number",
    "p_bank",
    "p_iban",
    "p_active",
  ],
  account: ["p_user", "p_active"],
  // Making a fresh account a doctor or platform owner (migration 039).
  "account-role": ["p_user", "p_role"],
  // The open-request and cancellation policy (migration 033), bound to the exact numbers.
  "request-policy": [
    "p_open_request_minutes",
    "p_min_notice_minutes",
    "p_open_request_lead_minutes",
    "p_price_band_min_percent",
    "p_price_band_max_percent",
    "p_patient_free_cancel_hours",
    "p_late_cancel_fee_percent",
    "p_provider_strike_hours",
    "p_strike_limit",
    "p_strike_window_days",
    "p_pause_days",
  ],
  "close-account": [],
  // Adding or changing the mobile number: the code goes to the new number (migration 059).
  phone: ["p_phone"],
  mobile: ["p_phone"],
  // Administrators: SMS on/off and daily limit, and the phones that send SMS.
  "sms-settings": ["p_enabled", "p_daily_cap"],
  "sms-sender": ["p_id", "p_label", "p_device", "p_slot", "p_key"],
} as const;

/** Administrator actions: their codes always go by email, never SMS (a stolen SIM must not unlock them). */
export const adminPurposes: readonly OtpPurpose[] = [
  "admin",
  "settings",
  "account",
  "account-role",
  "request-policy",
  "commission",
  "owner-account",
  "sms-settings",
  "sms-sender",
];
export type CodeChannel = "email" | "sms";
/** Where a code goes: an email address or a +92 mobile number. */
export type Destination = { channel: CodeChannel; to: string };

/**
 * Where a signed-in person's security codes go: their email, or their verified mobile number when the
 * account has no email. Administrator actions always use email.
 */
export async function accountDestination(
  userId: string,
  purpose: OtpPurpose,
): Promise<Destination> {
  const { rows } = await authenticationPool().query<{
    email: string;
    phoneNumber: string | null;
    phoneVerified: boolean;
  }>(
    'select email,"phoneNumber","phoneVerified" from public.identity_users where id=$1',
    [userId],
  );
  const user = rows[0];
  if (!user) throw new Error("Sign in again to continue.");
  if (!isPhoneOnlyEmail(user.email) || adminPurposes.includes(purpose))
    return { channel: "email", to: user.email.toLowerCase() };
  if (user.phoneNumber && user.phoneVerified)
    return { channel: "sms", to: user.phoneNumber };
  throw new Error("Verify your mobile number first.");
}
export type OtpPurpose = keyof typeof otpPurposes;
export function otpContext(
  purpose: OtpPurpose,
  form: FormData,
  sessionId = "",
) {
  const values: Record<string, string> = { session: sessionId };
  for (const key of otpPurposes[purpose])
    values[key] = String(form.get(key) ?? "");
  return operationDigest(purpose, values, process.env.BETTER_AUTH_SECRET!);
}
/** The email address or mobile number a signed-in person's code for this action went to. */
export async function codeTo(userId: string, purpose: OtpPurpose) {
  return (await accountDestination(userId, purpose)).to;
}

/** Issues a code by email or SMS. */
export async function issueCode(
  destination: Destination,
  actor: string | null,
  purpose: OtpPurpose,
  context: string,
  deliver = true,
) {
  return destination.channel === "sms"
    ? issueSmsOtp(destination.to, actor, purpose, context, deliver)
    : issueOtp(destination.to, actor, purpose, context, deliver);
}

async function requestNetwork() {
  const requestHeaders = await headers();
  return process.env.VERCEL
    ? (requestHeaders.get("x-vercel-forwarded-for") ?? "unknown")
    : "local";
}

/** The hashed network of this request, for the SMS limits and the bot check. */
export async function networkHash() {
  return otpDigest(await requestNetwork(), process.env.BETTER_AUTH_SECRET!);
}

const smsActions: Partial<Record<OtpPurpose, string>> = {
  login: "sign in",
  recover: "reset your password",
  phone: "confirm this mobile number",
};

export async function issueSmsOtp(
  phone: string,
  actor: string | null,
  purpose: OtpPurpose,
  context: string,
  deliver = true,
) {
  const pool = authenticationPool();
  const secret = process.env.BETTER_AUTH_SECRET!;
  const otp = newOtp(secret);
  const result = await pool.query(
    "select private.issue_sms_challenge($1,$2,$3,$4,$5,$6,$7) as status",
    [otp.id, actor, phone, purpose, context, otp.hash, await networkHash()],
  );
  const status: string = result.rows[0].status;
  if (status !== "created")
    throw status === "cooldown"
      ? new Error("Wait 60 seconds before requesting another code.")
      : status === "limited"
        ? new Error("Too many requests. Please try again later.")
        : new SmsUnavailable();
  const deliverCode = async () => {
    if (!deliver) return;
    try {
      await deliverSms(
        pool,
        phone,
        smsCodeText(
          otp.code,
          smsActions[purpose] ?? "confirm this change",
          brand.name,
        ),
      );
      await pool.query(
        "update private.email_challenges set delivered_at=now() where id=$1",
        [otp.id],
      );
    } catch {
      await pool.query(
        "update private.email_challenges set revoked_at=now() where id=$1",
        [otp.id],
      );
      throw new SmsUnavailable();
    }
  };
  if (purpose === "recover") {
    // Same as email: the answer never reveals whether the number has an account.
    after(async () => {
      try {
        await deliverCode();
      } catch {
        console.error("Recovery SMS delivery failed.");
      }
    });
  } else await deliverCode();
  const expiry = await pool.query(
    "select expires_at from private.email_challenges where id=$1",
    [otp.id],
  );
  return {
    id: otp.id,
    expiresAt: new Date(expiry.rows[0].expires_at).toISOString(),
    channel: "sms" as const,
    message:
      purpose === "recover"
        ? "If this number has an account, a code will arrive by SMS shortly."
        : `We sent a code by SMS to ${maskPhone(phone)}. It can take up to a minute.`,
  };
}

export async function issueOtp(
  email: string,
  actor: string | null,
  purpose: OtpPurpose,
  context: string,
  deliver = true,
) {
  if (!canDeliverAccountEmail(email))
    throw new Error(
      "Email sending is not configured. Contact your administrator.",
    );
  const pool = authenticationPool();
  await pool.query(
    "with retired as (delete from private.email_challenges where expires_at<now()-interval '7 days') delete from private.trusted_email_devices where expires_at<now()",
  );
  const secret = process.env.BETTER_AUTH_SECRET!;
  const otp = newOtp(secret);
  const ip = await requestNetwork();
  const result = await pool.query(
    "select private.issue_email_challenge($1,$2,$3,$4,$5,$6,$7) as status",
    [
      otp.id,
      actor,
      email.toLowerCase(),
      purpose,
      context,
      otp.hash,
      otpDigest(ip, secret),
    ],
  );
  if (result.rows[0].status !== "created")
    throw new Error(
      result.rows[0].status === "cooldown"
        ? "Wait 60 seconds before requesting another code."
        : "Too many requests. Please try again later.",
    );
  const deliverCode = async () => {
    if (!deliver) return;
    try {
      const { t } = i18n;
      const action = t(
        (["login", "recover", "password", "email"].includes(purpose)
          ? `email.action.${purpose}`
          : "email.action.other") as MessageKey,
      );
      await sendAccountMail(pool, {
        to: email,
        subject: t("email.codeSubject"),
        text: t("email.codeText", { code: otp.code, action }),
      });
      await pool.query(
        "update private.email_challenges set delivered_at=now() where id=$1",
        [otp.id],
      );
    } catch {
      await pool.query(
        "update private.email_challenges set revoked_at=now() where id=$1",
        [otp.id],
      );
      throw new Error("Email could not be sent. Try again later.");
    }
  };
  if (purpose === "recover") {
    // Avoid exposing account existence through SMTP latency or delivery errors.
    after(async () => {
      try {
        await deliverCode();
      } catch {
        console.error("Recovery email delivery failed.");
      }
    });
  } else await deliverCode();
  const expiry = await pool.query(
    "select expires_at from private.email_challenges where id=$1",
    [otp.id],
  );
  return {
    id: otp.id,
    expiresAt: new Date(expiry.rows[0].expires_at).toISOString(),
    channel: "email" as const,
    message: email.endsWith(".test")
      ? "If eligible, a code will be saved in the private demonstration inbox. No external email is sent."
      : purpose === "login"
        ? "Your sign-in code has been sent. Check your inbox and enter the code below. If needed, check Spam."
        : "If this request is eligible, a code will arrive by email. Check your inbox and spam folder.",
  };
}
/** Checks a code sent to an email address or a +92 number (the destination it was sent to). */
export async function consumeOtp(
  form: FormData,
  email: string,
  purpose: OtpPurpose,
  sessionId = "",
) {
  const id = String(form.get("otp_id") ?? "");
  const code = String(form.get("otp_code") ?? "");
  if (!/^[a-f0-9-]{36}$/.test(id) || !/^\d{6}$/.test(code))
    throw new Error("Enter the six-digit code before continuing.");
  const result = await authenticationPool().query(
    "select private.consume_email_challenge($1,$2,$3,$4,$5) as valid",
    [
      id,
      email.toLowerCase(),
      purpose,
      otpContext(purpose, form, sessionId),
      otpDigest(`${id}:${code}`, process.env.BETTER_AUTH_SECRET!),
    ],
  );
  if (!result.rows[0].valid)
    throw new Error(
      "Code is incorrect, expired or already used. Request a new code if needed.",
    );
}
export async function securityNotice(email: string, action: string) {
  // No email on the account: the notice waits in the app's notifications instead.
  if (isPhoneOnlyEmail(email)) {
    try {
      await authenticationPool().query(
        "select private.security_notice(id,$2) from public.identity_users where lower(email)=lower($1)",
        [email, action.slice(0, 250)],
      );
    } catch {
      console.error("Security notification could not be saved.");
    }
    return;
  }
  try {
    await sendAccountMail(authenticationPool(), {
      to: email,
      subject: "CareAtHome security activity",
      text: `${action}\nIf you did not do this, reset your password and contact your administrator immediately.`,
    });
  } catch {
    console.error("Security notification delivery failed.");
  }
}
