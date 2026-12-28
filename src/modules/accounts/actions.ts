"use server";
import { phoneSignInOn } from "@/modules/sms/send";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { configured } from "@/lib/database/server";
import { getAuth } from "@/lib/database/auth-server";
import { loginSchema, registrationSchema } from "./validation";
import { getBrand } from "@/lib/brand-server";
import { breachedPasswordMessage, passwordBreached } from "./breached-password";
import { randomBytes } from "node:crypto";
import { authenticationPool } from "@/lib/database/auth-server";
import { looksLikePhone, normalizePhone, phoneOnlyEmail } from "@/lib/phone";

/**
 * The account's sign-in email for what was typed in the sign-in box: the email itself, or, for a mobile
 * number, the account that verified it (or, for an account made with only that number and not yet
 * verified, that account). Null when no account matches.
 */
async function signInEmailFor(identifier: string) {
  if (!looksLikePhone(identifier)) return identifier.trim().toLowerCase();
  const phone = normalizePhone(identifier);
  if (!phone) return null;
  const { rows } = await authenticationPool().query<{ email: string }>(
    `select email from public.identity_users where "phoneNumber"=$1
     and ("phoneVerified" or email like 'ph-%@phone.careathome.invalid')
     order by "phoneVerified" desc, "createdAt" desc limit 1`,
    [phone],
  );
  return rows[0]?.email ?? null;
}
function message(text: string, mode = "login"): never {
  redirect("/auth?mode=" + mode + "&message=" + encodeURIComponent(text));
}
export async function authenticate(form: FormData) {
  if (!configured()) message("Application services are not configured yet.");
  const mode = String(form.get("mode"));
  const auth = getAuth();
  const requestHeaders = await headers();
  if (mode === "register") {
    const parsed = registrationSchema.safeParse(Object.fromEntries(form));
    if (!parsed.success) message(parsed.error.issues[0].message, "register");
    let v = parsed.data;
    // SMS sign-in switched off (migration 060): the email gets the code, and an active mobile
    // number is required with agreement to be contacted about care (migration 061).
    const phoneOn = await phoneSignInOn(authenticationPool());
    const duplicate =
      "An account already uses this email or mobile number. Sign in, or reset your password if you forgot it.";
    if (!phoneOn) {
      if (!v.email) message("Enter your email address.", "register");
      if (!v.phone)
        message(
          "Enter your active mobile number, for example 0300 1234567.",
          "register",
        );
      if (form.get("phone_consent") !== "on")
        message(
          "Tick the box to agree we may call you on this number about your care.",
          "register",
        );
      v = { ...v, via: "email" };
      const taken = await authenticationPool().query(
        "select 1 from public.identity_users where lower(email)=$1",
        [v.email],
      );
      if (taken.rows.length) message(duplicate, "register");
    } else if (v.role === "provider" && !v.phone)
      message(
        "Enter your mobile number. Nurses and physiotherapists need one so patients' bookings can reach them.",
        "register",
      );
    // The administrator can pause new patient or professional accounts (the database refuses them too).
    const { features } = await getBrand();
    if (
      !(v.role === "provider"
        ? features.signupProfessionals
        : features.signupPatients)
    )
      message(
        "New accounts of this kind are paused at the moment. Please try again later or contact support.",
        "register",
      );
    if (await passwordBreached(v.password))
      message(breachedPasswordMessage, "register");
    // One number, one account: a number another account has verified can't be used again.
    if (v.phone) {
      const free = await authenticationPool().query<{ ok: boolean }>(
        "select private.phone_available($1) as ok",
        [v.phone],
      );
      if (!free.rows[0]?.ok)
        message(
          phoneOn
            ? "This mobile number is already linked to an account. Sign in, or reset your password if you forgot it."
            : duplicate,
          "register",
        );
    }
    // No email given: the account gets a placeholder address that is never shown or emailed.
    const email = v.email ?? phoneOnlyEmail(randomBytes(12).toString("hex"));
    let failed = false;
    try {
      const created = await auth.api.signUpEmail({
        headers: requestHeaders,
        body: {
          email,
          password: v.password,
          name: v.name,
          accountType: v.role,
          ...(v.role === "provider" ? { profession: v.profession } : {}),
        },
      });
      // If someone took the number a moment ago, the account still opens and the
      // "Add your mobile number" screen asks for another one.
      if (v.phone)
        await authenticationPool()
          .query(
            phoneOn
              ? "select private.set_pending_phone($1,$2)"
              : "select private.set_mobile($1,$2,true)",
            [created.user.id, v.phone],
          )
          .catch(() => undefined);
      await auth.api.signInEmail({
        headers: requestHeaders,
        body: { email, password: v.password },
      });
    } catch {
      failed = true;
    }
    if (failed)
      message(
        v.email
          ? "Registration could not be completed. If this email already has a CareAtHome account, sign in instead or use a different email."
          : "Registration could not be completed. Please try again.",
        "register",
      );
    redirect(v.via === "sms" ? "/auth/email-code?via=sms" : "/auth/email-code");
  }
  if (mode === "recover") {
    redirect("/auth/recovery");
  }
  const parsed = loginSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    message("Enter your email or mobile number, and your password.");
  let failed = false,
    needsMfa = false;
  try {
    const email = await signInEmailFor(parsed.data.email);
    if (!email) throw new Error("No account");
    const result = await auth.api.signInEmail({
      headers: requestHeaders,
      body: { email, password: parsed.data.password },
    });
    needsMfa =
      "twoFactorRedirect" in result && result.twoFactorRedirect === true;
  } catch {
    failed = true;
  }
  if (failed)
    message("Unable to sign in with those details. Please try again.");
  redirect(needsMfa ? "/auth/verify" : "/dashboard");
}
export async function logout() {
  await getAuth().api.signOut({ headers: await headers() });
  redirect("/auth");
}
/** Automatic sign-out after inactivity (see IdleGuard). */
export async function idleLogout() {
  await getAuth()
    .api.signOut({ headers: await headers() })
    .catch(() => undefined);
  redirect(
    "/auth?message=" +
      encodeURIComponent(
        "You were signed out after a period of inactivity, to keep your information private.",
      ),
  );
}
export async function verifyLogin(form: FormData) {
  const code = z
    .string()
    .regex(/^\d{6}$/)
    .safeParse(form.get("code"));
  if (!code.success)
    redirect("/auth/verify?message=Enter%20a%20six-digit%20code.");
  let failed = false;
  try {
    await getAuth().api.verifyTOTP({
      headers: await headers(),
      body: { code: code.data, trustDevice: false },
    });
  } catch {
    failed = true;
  }
  if (failed)
    redirect(
      "/auth/verify?message=The%20code%20was%20not%20accepted.%20Try%20again.",
    );
  redirect("/dashboard");
}
export async function verifyRecoveryCode(form: FormData) {
  const code = z.string().min(5).max(128).safeParse(form.get("recovery_code"));
  if (!code.success)
    redirect("/auth/verify?message=Enter%20a%20recovery%20code.");
  let failed = false;
  try {
    await getAuth().api.verifyBackupCode({
      headers: await headers(),
      body: { code: code.data, trustDevice: false },
    });
  } catch {
    failed = true;
  }
  if (failed)
    redirect("/auth/verify?message=Recovery%20code%20was%20not%20accepted.");
  redirect("/dashboard");
}
