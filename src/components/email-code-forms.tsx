"use client";
import { useState, type FormEvent } from "react";
import { Button } from "./ui/button";
import { EmailOtp } from "./email-otp";
import { SecurityForm, PasswordField } from "./security-form";
import {
  verifySessionEmail,
  recoverWithOtp,
} from "@/modules/accounts/otp-actions";
import { useI18n } from "@/i18n/client";
export function SessionEmailForm() {
  const { t, text } = useI18n();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      const result = await verifySessionEmail({}, form);
      if (result.verified) {
        // Discard prefetched anonymous/pending dashboard routes after assurance changes.
        window.location.replace("/dashboard");
        return;
      }
      setError(result.error ? text(result.error) : t("otp.verifyFailed"));
    } catch {
      setError(t("otp.verifyOffline"));
    }
    setPending(false);
  }
  return (
    <form onSubmit={verify} className="form-stack" aria-busy={pending}>
      <EmailOtp purpose="login" autoSend />
      <label className="check-label">
        <input name="remember" type="checkbox" />
        {t("otp.remember")}
      </label>
      <p className="hint">{t("otp.rememberHint")}</p>
      {error && (
        <p role="alert" className="notice error">
          {error}
        </p>
      )}
      {pending && <p role="status">{t("otp.verifying")}</p>}
      <Button type="submit" disabled={pending}>
        {pending ? t("otp.opening") : t("auth.verifyContinue")}
      </Button>
    </form>
  );
}
export function OtpRecoveryForm() {
  const { t } = useI18n();
  return (
    <SecurityForm action={recoverWithOtp} label={t("otp.resetSecurely")}>
      <label>
        {t("auth.email")}
        <input
          type="email"
          name="email"
          autoComplete="email"
          maxLength={254}
          required
        />
      </label>
      <PasswordField
        name="new_password"
        label={t("sec.newPassword")}
        newPassword
      />
      <PasswordField
        name="confirm_password"
        label={t("sec.confirmPassword")}
        newPassword
      />
      <EmailOtp purpose="recover" />
      <p className="hint">{t("otp.resetHint")}</p>
    </SecurityForm>
  );
}
