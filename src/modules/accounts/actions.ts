"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { configured } from "@/lib/database/server";
import { getAuth } from "@/lib/database/auth-server";
import { loginSchema, registrationSchema } from "./validation";
import { getBrand } from "@/lib/brand-server";
import { breachedPasswordMessage, passwordBreached } from "./breached-password";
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
    const v = parsed.data;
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
    let failed = false;
    try {
      await auth.api.signUpEmail({
        headers: requestHeaders,
        body: {
          email: v.email,
          password: v.password,
          name: v.name,
          accountType: v.role,
          ...(v.role === "provider" ? { profession: v.profession } : {}),
        },
      });
      await auth.api.signInEmail({
        headers: requestHeaders,
        body: { email: v.email, password: v.password },
      });
    } catch {
      failed = true;
    }
    if (failed)
      message(
        "Registration could not be completed. If this email already has a CareAtHome account, sign in instead or use a different email.",
        "register",
      );
    redirect("/auth/email-code");
  }
  if (mode === "recover") {
    redirect("/auth/recovery");
  }
  const parsed = loginSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) message("Enter a valid email address and password.");
  let failed = false,
    needsMfa = false;
  try {
    const result = await auth.api.signInEmail({
      headers: requestHeaders,
      body: parsed.data,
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
