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
export type CodeChannelOption = {
  channel: "email" | "sms";
  /** Shown half-hidden, such as "mu•••@gmail.com" or "0300 ••••567". */
  masked: string;
};

export function SessionEmailForm({
  options = [],
  initial = "email",
}: {
  options?: CodeChannelOption[];
  initial?: "email" | "sms";
}) {
  const { t, text } = useI18n();
  const [channel, setChannel] = useState<"email" | "sms">(
    options.some((option) => option.channel === initial)
      ? initial
      : (options[0]?.channel ?? "email"),
  );
  const hasEmail = options.some((option) => option.channel === "email");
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
      <input type="hidden" name="channel" value={channel} />
      {options.length > 1 && (
        <fieldset className="role-choice code-channel">
          <legend>{t("otp.sendBy")}</legend>
          {options.map((option) => (
            <label className="choice-card" key={option.channel}>
              <input
                type="radio"
                name="channel_choice"
                value={option.channel}
                checked={channel === option.channel}
                onChange={() => setChannel(option.channel)}
              />
              <strong>
                {option.channel === "sms" ? t("otp.bySms") : t("otp.byEmail")}
              </strong>
              <small>
                <bdi>{option.masked}</bdi>
              </small>
            </label>
          ))}
        </fieldset>
      )}
      <EmailOtp
        key={channel}
        purpose="login"
        autoSend
        channel={channel}
        onUseEmail={
          hasEmail && channel === "sms" ? () => setChannel("email") : undefined
        }
      />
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
export function OtpRecoveryForm({ phone = false }: { phone?: boolean }) {
  const { t } = useI18n();
  return (
    <SecurityForm action={recoverWithOtp} label={t("otp.resetSecurely")}>
      {phone ? (
        <label>
          {t("auth.identifier")}
          <input
            type="text"
            name="email"
            autoComplete="username"
            maxLength={254}
            required
          />
          <small>{t("auth.identifierHint")}</small>
        </label>
      ) : (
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
      )}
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
