"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  authenticationPool,
  verifiedSession,
} from "@/lib/database/auth-server";
import { normalizePhone } from "@/lib/phone";
import { securityError, securitySession } from "./security";
import { consumeOtp, securityNotice } from "./otp";
import type { SecurityState } from "./security-actions";

/**
 * Adds or changes the account's mobile number. The code went by SMS to the new number, which proves
 * the person holds it. A number can belong to one account only; a released number stays reserved
 * for 30 days (private.verify_phone, migration 059).
 */
export async function saveMobileNumber(
  _state: SecurityState,
  form: FormData,
): Promise<SecurityState> {
  const phone = normalizePhone(String(form.get("p_phone") ?? ""));
  if (!phone)
    return {
      error: "Enter a Pakistani mobile number, for example 0300 1234567.",
    };
  form.set("p_phone", phone);
  try {
    const session = await securitySession(
      String(form.get("current_password") ?? ""),
    );
    await consumeOtp(form, phone, "phone", session.session.id);
    try {
      await authenticationPool().query("select private.verify_phone($1,$2)", [
        session.user.id,
        phone,
      ]);
    } catch {
      throw new Error(
        "This mobile number is already linked to another account.",
      );
    }
    await securityNotice(
      session.user.email,
      "Your mobile number was verified. Codes can now be sent to it by SMS.",
    );
    revalidatePath("/dashboard", "layout");
    return { message: "Mobile number verified." };
  } catch (error) {
    return { error: securityError(error) };
  }
}

/**
 * The one-time "Add your active mobile number" screen (migration 061): for accounts made before the
 * number was required, and Google sign-ups. No password or code: it only fills an empty number.
 * Changing a number later needs the password and an email code (Settings).
 */
export async function saveRequiredMobile(
  _state: SecurityState,
  form: FormData,
): Promise<SecurityState> {
  const phone = normalizePhone(String(form.get("p_phone") ?? ""));
  if (!phone)
    return {
      error: "Enter a Pakistani mobile number, for example 0300 1234567.",
    };
  if (form.get("phone_consent") !== "on")
    return {
      error:
        "Tick the box to agree we may call you on this number about your care.",
    };
  const session = await verifiedSession();
  if (!session) return { error: "Sign in again to continue" };
  const pool = authenticationPool();
  const empty = await pool.query(
    'select 1 from public.identity_users where id=$1 and "phoneNumber" is null',
    [session.user.id],
  );
  if (!empty.rows.length) redirect("/dashboard");
  try {
    await pool.query("select private.set_mobile($1,$2,true)", [
      session.user.id,
      phone,
    ]);
  } catch {
    return {
      error:
        "This mobile number is already used by another account. Enter your own active number, or contact support if it is yours.",
    };
  }
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard");
}

/** Settings: change the active mobile number with the password and an email code (no SMS). */
export async function changeMobileNumber(
  _state: SecurityState,
  form: FormData,
): Promise<SecurityState> {
  const phone = normalizePhone(String(form.get("p_phone") ?? ""));
  if (!phone)
    return {
      error: "Enter a Pakistani mobile number, for example 0300 1234567.",
    };
  form.set("p_phone", phone);
  try {
    const session = await securitySession(
      String(form.get("current_password") ?? ""),
    );
    await consumeOtp(
      form,
      session.user.email.toLowerCase(),
      "mobile",
      session.session.id,
    );
    try {
      await authenticationPool().query(
        "select private.set_mobile($1,$2,true)",
        [session.user.id, phone],
      );
    } catch {
      throw new Error(
        "This mobile number is already linked to another account.",
      );
    }
    await securityNotice(session.user.email, "Your mobile number was changed.");
    revalidatePath("/dashboard", "layout");
    return { message: "Mobile number saved." };
  } catch (error) {
    return { error: securityError(error) };
  }
}
