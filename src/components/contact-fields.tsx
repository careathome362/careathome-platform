"use client";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";

/** Types "03001234567" as "0300 1234567"; "+92 300 1234567" and "923001234567" are kept as typed. */
function tidy(value: string) {
  const digits = value.replace(/[^\d+]/g, "");
  if (/^03\d{0,9}$/.test(digits))
    return digits.length > 4
      ? `${digits.slice(0, 4)} ${digits.slice(4)}`
      : digits;
  return value;
}

/**
 * Sign-up contacts: an email, a Pakistani mobile number, or both (at least one), and where the first
 * code should go. One number or email can open only one account.
 */
export function ContactFields({
  emailPlaceholder,
  sms,
  professional,
}: {
  emailPlaceholder: string;
  /** False while SMS is switched off: the mobile number is still saved, the code goes by email. */
  sms: boolean;
  professional: boolean;
}) {
  const { t } = useI18n();
  const root = useRef<HTMLInputElement>(null);
  const [pro, setPro] = useState(professional);
  // The "who is this account for" choice sits above: a professional must give a mobile number.
  useEffect(() => {
    const form = root.current?.form;
    const changed = (event: Event) => {
      const target = event.target as HTMLInputElement;
      if (target.name === "role") setPro(target.value === "provider");
    };
    form?.addEventListener("change", changed);
    return () => form?.removeEventListener("change", changed);
  }, []);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [via, setVia] = useState<"email" | "sms">("email");
  const hasEmail = email.trim().length > 0;
  const hasPhone = phone.replace(/\D/g, "").length >= 10;
  const chosen =
    !hasEmail && hasPhone ? "sms" : !hasPhone || !sms ? "email" : via;
  return (
    <>
      <label>
        {t("auth.emailOptional")}
        <input
          name="email"
          type="email"
          autoComplete="email"
          placeholder={emailPlaceholder}
          maxLength={254}
          required={!hasPhone}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <label>
        {t("auth.mobile")}
        <span className="phone-field">
          <input
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="0300 1234567"
            maxLength={16}
            pattern="^(\+?92|0)?\s?3\d{2}[\s-]?\d{7}$"
            required={!hasEmail || pro}
            value={phone}
            onChange={(event) => setPhone(tidy(event.target.value))}
          />
        </span>
        <small>{pro ? t("auth.mobileHintPro") : t("auth.mobileHint")}</small>
      </label>
      <input ref={root} type="hidden" name="via" value={chosen} />
      {hasEmail && hasPhone && sms && (
        <fieldset className="role-choice code-channel">
          <legend>{t("otp.sendBy")}</legend>
          <label className="choice-card">
            <input
              type="radio"
              name="via_choice"
              checked={chosen === "email"}
              onChange={() => setVia("email")}
            />
            <strong>{t("otp.byEmail")}</strong>
          </label>
          <label className="choice-card">
            <input
              type="radio"
              name="via_choice"
              checked={chosen === "sms"}
              onChange={() => setVia("sms")}
            />
            <strong>{t("otp.bySms")}</strong>
          </label>
        </fieldset>
      )}
    </>
  );
}
