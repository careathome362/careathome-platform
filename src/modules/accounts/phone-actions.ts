"use server";
import { revalidatePath } from "next/cache";
import { authenticationPool } from "@/lib/database/auth-server";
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
