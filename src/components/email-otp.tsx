"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { MailCheck, MessageSquareText } from "lucide-react";
import { sendSecurityOtp } from "@/modules/accounts/otp-actions";
import type { OtpPurpose } from "@/modules/accounts/otp";
import { useI18n } from "@/i18n/client";
import { Turnstile } from "./turnstile";

type OtpCredential = Credential & { code?: string };

export function EmailOtp({
  purpose,
  autoSend = false,
  channel,
  onUseEmail,
}: {
  purpose: OtpPurpose;
  autoSend?: boolean;
  /** Where the code is going, when the screen already knows (sign-in). */
  channel?: "email" | "sms";
  /** Offered when an SMS fails or doesn't arrive: switch this screen to email. */
  onUseEmail?: () => void;
}) {
  const { t, text } = useI18n();
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const started = useRef(false);
  const sending = useRef(false);
  const deadline = useRef(0);
  const labelId = useId();
  const [state, setState] = useState<{
    id?: string;
    message?: string;
    error?: string;
    changed?: boolean;
    channel?: "email" | "sms";
    smsFailed?: boolean;
    challenge?: string;
  }>({});
  const [sentAt, setSentAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(
      () =>
        setSeconds(
          Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)),
        ),
      1000,
    );
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const form = root.current?.closest("form");
    const changed = (event: Event) => {
      const target = event.target as HTMLInputElement;
      if (
        target.name &&
        ![
          "otp_code",
          "remember",
          "current_password",
          "password",
          "confirm_password",
          "channel",
          "channel_choice",
          "cf-turnstile-response",
        ].includes(target.name)
      ) {
        setState((current) =>
          current.id
            ? {
                message: "Details changed. Request a new code for this action.",
                changed: true,
              }
            : current,
        );
      }
    };
    form?.addEventListener("input", changed);
    return () => form?.removeEventListener("input", changed);
  }, []);
  const send = useCallback(async () => {
    if (sending.current) return;
    const form = root.current?.closest("form");
    if (!form) return;
    for (const element of Array.from(form.elements)) {
      if (
        (element instanceof HTMLInputElement ||
          element instanceof HTMLSelectElement ||
          element instanceof HTMLTextAreaElement) &&
        element.name !== "otp_code" &&
        !element.checkValidity()
      ) {
        element.reportValidity();
        return;
      }
    }
    sending.current = true;
    setBusy(true);
    try {
      const result = await sendSecurityOtp(purpose, new FormData(form));
      setState(result);
      if (result.id) {
        setSentAt(Date.now());
        deadline.current =
          autoSend && result.expiresAt
            ? Date.parse(result.expiresAt)
            : Date.now() + 60000;
        setSeconds(
          Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)),
        );
        if (input.current) input.current.value = "";
        input.current?.focus();
      }
    } catch {
      setState({ error: t("otp.sendFailed") });
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }, [purpose, autoSend, t]);
  const via = state.channel ?? channel ?? "email";
  // One-tap fill: Android Chrome reads the "@site #code" line at the end of our SMS (Web OTP).
  useEffect(() => {
    if (via !== "sms" || !state.id || !("OTPCredential" in window)) return;
    const stop = new AbortController();
    navigator.credentials
      .get({
        otp: { transport: ["sms"] },
        signal: stop.signal,
      } as CredentialRequestOptions)
      .then((credential) => {
        const code = (credential as OtpCredential | null)?.code;
        if (code && input.current && /^\d{6}$/.test(code)) {
          input.current.value = code;
          input.current.dispatchEvent(new Event("input", { bubbles: true }));
        }
      })
      .catch(() => undefined);
    return () => stop.abort();
  }, [via, state.id]);
  const [smsLate, setSmsLate] = useState(false);
  // After a minute without the SMS, offer email.
  useEffect(() => {
    if (via !== "sms" || !sentAt) return;
    const timer = setTimeout(() => setSmsLate(true), 60000);
    return () => clearTimeout(timer);
  }, [via, sentAt]);
  useEffect(() => {
    if (autoSend && !started.current) {
      started.current = true;
      void send();
    }
  }, [autoSend, send]);
  return (
    <div
      ref={root}
      className="email-otp"
      aria-busy={busy}
      data-auto-send={autoSend || undefined}
    >
      <div className="email-otp-heading">
        {via === "sms" ? (
          <MessageSquareText size={20} aria-hidden="true" />
        ) : (
          <MailCheck size={20} aria-hidden="true" />
        )}
        <strong>
          {via === "sms" ? t("otp.headingSms") : t("otp.heading")}
        </strong>
      </div>
      <p className="hint">
        {autoSend ? t("otp.autoHint") : t("otp.manualHint")}
      </p>
      <button
        type="button"
        className="secondary-link"
        onClick={send}
        disabled={busy || seconds > 0}
      >
        {busy
          ? t("otp.sending")
          : seconds > 0
            ? autoSend
              ? t("otp.expiresIn", {
                  time: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`,
                })
              : t("otp.resendIn", { seconds })
            : state.id
              ? t("otp.sendNew")
              : t("otp.send")}
      </button>
      {autoSend && state.id && seconds === 0 && !busy && (
        <p role="status" className="notice">
          {t("otp.expired")}
        </p>
      )}
      <input type="hidden" name="otp_id" value={state.id ?? ""} />
      {state.challenge && (
        <Turnstile siteKey={state.challenge} label={t("otp.robot")} />
      )}
      <label htmlFor={labelId}>
        {via === "sms" ? t("otp.codeLabelSms") : t("otp.codeLabel")}
      </label>
      <input
        ref={input}
        id={labelId}
        name="otp_code"
        className="otp-input"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        minLength={6}
        maxLength={6}
        required
        aria-describedby={`${labelId}-help`}
      />
      <small id={`${labelId}-help`}>
        {via === "sms" ? t("otp.codeHelpSms") : t("otp.codeHelp")}
      </small>
      {state.error && (
        <p role="alert" className="notice error">
          {text(state.error)}
        </p>
      )}
      {onUseEmail && (state.smsFailed || smsLate) && (
        <p className="notice">
          {smsLate && !state.smsFailed && <>{t("otp.notArrived")} </>}
          <button type="button" className="text-link" onClick={onUseEmail}>
            {t("otp.useEmail")}
          </button>
        </p>
      )}
      {state.message && (
        <p role="status" className="notice">
          {state.changed ? t("otp.detailsChanged") : text(state.message)}
        </p>
      )}
    </div>
  );
}
