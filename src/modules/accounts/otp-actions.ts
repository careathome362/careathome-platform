"use server";
import { headers, cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { authenticationPool, getAuth } from "@/lib/database/auth-server";
import { securitySession, tokenHash } from "./security";
import {
  issueCode,
  consumeOtp,
  otpContext,
  otpPurposes,
  type OtpPurpose,
  securityNotice,
  accountDestination,
  adminPurposes,
  networkHash,
  type Destination,
} from "./otp";
import { looksLikePhone, normalizePhone, isPhoneOnlyEmail } from "@/lib/phone";
import { smsOffered, smsUnavailableMessage } from "@/modules/sms/send";
import { turnstilePassed, turnstileSiteKey } from "./turnstile";
import { deviceLabel } from "@/lib/device-label";
import { otpDigest } from "./otp-crypto";
import { breachedPasswordMessage, passwordBreached } from "./breached-password";

async function pendingSession() {
  const session = await getAuth().api.getSession({
    headers: await headers(),
    query: { disableCookieCache: true },
  });
  if (
    !session ||
    Date.now() - new Date(session.session.createdAt).getTime() > 86400000
  )
    throw new Error("Sign in again to continue.");
  const active = await authenticationPool().query(
    "select active from public.profiles where id=$1",
    [session.user.id],
  );
  if (!active.rows[0]?.active) throw new Error("Sign in again to continue.");
  return session;
}
function publicError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  return /^(Enter |Code is |Wait 60|Too many|Email |Sign in again|Check your current|Verify two-step|Not permitted|We couldn't send|Verify your mobile|This mobile number|Please confirm|Administrators get)/.test(
    message,
  )
    ? message
    : "Unable to complete verification. Please try again.";
}
/**
 * Where the sign-in code goes for this session: the channel the person picked, if the account has it.
 * Administrators always get theirs by email.
 */
async function signInDestination(
  session: Awaited<ReturnType<typeof pendingSession>>,
  picked: string,
): Promise<Destination> {
  const pool = authenticationPool();
  const { rows } = await pool.query<{
    email: string;
    phoneNumber: string | null;
    role: string;
  }>(
    'select u.email,u."phoneNumber",p.role from public.identity_users u join public.profiles p on p.id=u.id where u.id=$1',
    [session.user.id],
  );
  const user = rows[0];
  if (!user) throw new Error("Sign in again to continue.");
  const hasEmail = !isPhoneOnlyEmail(user.email);
  if (picked === "sms" && user.role === "admin")
    throw new Error("Administrators get codes by email.");
  if (
    (picked === "sms" || !hasEmail) &&
    user.phoneNumber &&
    user.role !== "admin"
  )
    return { channel: "sms", to: user.phoneNumber };
  if (hasEmail) return { channel: "email", to: user.email.toLowerCase() };
  throw new Error("Sign in again to continue.");
}

/** What was typed on the reset-password page: an email address or a mobile number. */
async function recoveryDestination(
  form: FormData,
): Promise<{ destination: Destination; actor: string | null }> {
  const typed = String(form.get("email") ?? "").trim();
  const pool = authenticationPool();
  if (looksLikePhone(typed)) {
    const phone = normalizePhone(typed);
    if (!phone)
      throw new Error(
        "Enter a Pakistani mobile number, for example 0300 1234567.",
      );
    form.set("email", phone);
    const user = await pool.query<{ id: string }>(
      'select u.id from public.identity_users u join public.profiles p on p.id=u.id where u."phoneNumber"=$1 and u."phoneVerified" and p.active and p.role<>\'admin\'',
      [phone],
    );
    return {
      destination: { channel: "sms", to: phone },
      actor: user.rows[0]?.id ?? null,
    };
  }
  const email = z.email().parse(typed.toLowerCase());
  form.set("email", email);
  const user = await pool.query<{ id: string }>(
    "select u.id from public.identity_users u join public.profiles p on p.id=u.id where lower(u.email)=$1 and p.active",
    [email],
  );
  return {
    destination: { channel: "email", to: email },
    actor: user.rows[0]?.id ?? null,
  };
}

/** Before an SMS: when traffic looks wrong, ask for the bot check (if it is set up). */
async function botCheckNeeded(form: FormData) {
  const siteKey = turnstileSiteKey();
  if (!siteKey) return null;
  const needed = await authenticationPool().query<{ needed: boolean }>(
    "select private.sms_needs_check($1) as needed",
    [await networkHash()],
  );
  if (!needed.rows[0]?.needed) return null;
  return (await turnstilePassed(form.get("cf-turnstile-response")))
    ? null
    : siteKey;
}

export async function sendSecurityOtp(
  purposeInput: string,
  form: FormData,
): Promise<{
  id?: string;
  expiresAt?: string;
  message?: string;
  error?: string;
  channel?: "email" | "sms";
  /** The SMS couldn't go out: the screen offers email instead. */
  smsFailed?: boolean;
  /** The bot check's site key, when it must be passed before this SMS. */
  challenge?: string;
}> {
  try {
    if (!Object.hasOwn(otpPurposes, purposeInput))
      throw new Error("Not permitted");
    const purpose = purposeInput as OtpPurpose;
    let destination: Destination,
      actor: string | null,
      sessionId = "",
      deliver = true;
    if (purpose === "recover") {
      const found = await recoveryDestination(form);
      destination = found.destination;
      actor = found.actor;
      deliver = Boolean(actor);
    } else if (purpose === "invite-accept" || purpose === "email-confirm") {
      const link = await authenticationPool().query(
        "select * from private.account_link_preview($1)",
        [tokenHash(String(form.get("token") ?? ""))],
      );
      if (
        !link.rows[0] ||
        link.rows[0].kind !== (purpose === "invite-accept" ? "admin" : "email")
      )
        throw new Error(
          "Code is unavailable because the invitation or verification link is invalid.",
        );
      destination = { channel: "email", to: link.rows[0].email };
      actor = null;
      if (purpose === "email-confirm") {
        const session = await securitySession(
          String(form.get("current_password") ?? ""),
        );
        actor = session.user.id;
        sessionId = session.session.id;
      }
    } else if (purpose === "login") {
      const session = await pendingSession();
      destination = await signInDestination(
        session,
        String(form.get("channel") ?? "email"),
      );
      actor = session.user.id;
      sessionId = session.session.id;
    } else if (purpose === "phone") {
      // A new number proves itself: the code goes to the number being added.
      const session = await securitySession(
        String(form.get("current_password") ?? ""),
      );
      const phone = normalizePhone(String(form.get("p_phone") ?? ""));
      if (!phone)
        throw new Error(
          "Enter a Pakistani mobile number, for example 0300 1234567.",
        );
      form.set("p_phone", phone);
      const free = await authenticationPool().query<{ ok: boolean }>(
        `select private.phone_available($1) or exists(select 1 from public.identity_users where id=$2 and "phoneNumber"=$1 and "phoneVerified") as ok`,
        [phone, session.user.id],
      );
      if (!free.rows[0]?.ok)
        throw new Error(
          "This mobile number is already linked to another account.",
        );
      destination = { channel: "sms", to: phone };
      actor = session.user.id;
      sessionId = session.session.id;
    } else {
      const session = await securitySession(
        String(form.get("current_password") ?? form.get("password") ?? ""),
        adminPurposes.includes(purpose),
      );
      destination = await accountDestination(session.user.id, purpose);
      actor = session.user.id;
      sessionId = session.session.id;
    }
    if (destination.channel === "sms") {
      if (!(await smsOffered(authenticationPool())))
        return { error: smsUnavailableMessage, smsFailed: true };
      const challenge = await botCheckNeeded(form);
      if (challenge)
        return {
          error: "Please confirm you're not a robot, then send the code again.",
          challenge,
        };
    }
    const context = otpContext(purpose, form, sessionId);
    if (purpose === "login") {
      // Refreshing the verification screen must not send or invalidate a code.
      const existing = await authenticationPool().query(
        "select id, expires_at from private.email_challenges where actor=$1 and email=$2 and purpose='login' and context_hash=$3 and delivered_at is not null and consumed_at is null and revoked_at is null and attempts<5 and expires_at>now() order by created_at desc limit 1",
        [actor, destination.to, context],
      );
      if (existing.rows[0])
        return {
          id: existing.rows[0].id,
          expiresAt: new Date(existing.rows[0].expires_at).toISOString(),
          channel: destination.channel,
          message:
            destination.channel === "sms"
              ? "We sent a code by SMS. It can take up to a minute."
              : "Your sign-in code has been sent. Check your inbox and enter the code below. If needed, check Spam.",
        };
    }
    return await issueCode(destination, actor, purpose, context, deliver);
  } catch (error) {
    const message = publicError(error);
    return {
      error: message,
      smsFailed: message === smsUnavailableMessage || undefined,
    };
  }
}
export async function verifySessionEmail(
  _state: { error?: string },
  form: FormData,
): Promise<{ error?: string; verified?: boolean }> {
  try {
    const session = await pendingSession();
    const destination = await signInDestination(
      session,
      String(form.get("channel") ?? "email"),
    );
    await consumeOtp(form, destination.to, "login", session.session.id);
    const pool = authenticationPool();
    if (destination.channel === "sms") {
      // The number is now this account's: no other account can use it (migration 059).
      try {
        await pool.query("select private.verify_phone($1,$2)", [
          session.user.id,
          destination.to,
        ]);
      } catch {
        throw new Error(
          "This mobile number is already linked to another account. Sign in to that account, or sign up with another number.",
        );
      }
    } else
      await pool.query(
        'update public.identity_users set "emailVerified"=true where id=$1',
        [session.user.id],
      );
    await pool.query(
      'update public.identity_sessions set "emailOtpVerified"=true where id=$1 and "userId"=$2',
      [session.session.id, session.user.id],
    );
    const jar = await cookies();
    if (form.get("remember") === "on") {
      const token = randomBytes(32).toString("hex");
      await pool.query(
        "insert into private.trusted_email_devices(token_hash,actor) values($1,$2)",
        [otpDigest(token, process.env.BETTER_AUTH_SECRET!), session.user.id],
      );
      jar.set("careathome_device", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 30 * 86400,
      });
    }
    // Next time, the code screen starts with the same choice.
    jar.set("careathome_via", destination.channel, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 365 * 86400,
    });
    const device = deviceLabel((await headers()).get("user-agent") ?? "");
    after(() =>
      securityNotice(
        session.user.email,
        destination.channel === "sms"
          ? `New sign-in with an SMS code on ${device}.`
          : `New sign-in with an email code on ${device}.`,
      ),
    );
  } catch (error) {
    return { error: publicError(error) };
  }
  return { verified: true };
}
export async function recoverWithOtp(
  _state: { error?: string },
  form: FormData,
): Promise<{ error?: string }> {
  try {
    const password = z
      .string()
      .min(12)
      .max(128)
      .parse(form.get("new_password"));
    if (password !== form.get("confirm_password"))
      throw new Error("Enter matching new passwords.");
    // Checked before the code is used, so the person can pick another password with the same code.
    if (await passwordBreached(password))
      return { error: breachedPasswordMessage };
    // The email address or mobile number typed in; the code went there.
    const { destination, actor } = await recoveryDestination(form);
    await consumeOtp(form, destination.to, "recover");
    const pool = authenticationPool();
    const user = { rows: actor ? [{ id: actor }] : [] };
    if (!user.rows[0])
      throw new Error("Code is incorrect, expired or already used.");
    const hash = await (await getAuth().$context).password.hash(password);
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query(
        'update public.identity_accounts set password=$1,"updatedAt"=now() where "userId"=$2 and "providerId"=\'credential\'',
        [hash, user.rows[0].id],
      );
      await client.query(
        'delete from public.identity_sessions where "userId"=$1',
        [user.rows[0].id],
      );
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
    const owner = await pool.query<{ email: string }>(
      "select email from public.identity_users where id=$1",
      [user.rows[0].id],
    );
    await securityNotice(
      owner.rows[0].email,
      "Your password was reset. Existing sessions and remembered devices were signed out. Authenticator protection remains enabled if previously configured.",
    );
  } catch (error) {
    return { error: publicError(error) };
  }
  redirect("/auth?message=Password%20reset.%20Sign%20in%20again.");
}
