"use client";
import { useState } from "react";
import { useI18n } from "@/i18n/client";

/** Types "03001234567" as "0300 1234567"; other ways of writing a number are kept as typed. */
export function tidyPhone(value: string) {
  const digits = value.replace(/[^\d+]/g, "");
  if (/^03\d{0,9}$/.test(digits))
    return digits.length > 4
      ? `${digits.slice(0, 4)} ${digits.slice(4)}`
      : digits;
  return value;
}

/**
 * The required "Your active mobile number" field with the agreement to be called about care
 * (migration 061). Pakistani mobiles only; one number can open one account.
 */
export function MobileField({
  name = "phone",
  consent = true,
  label,
  hint,
  required = true,
  defaultValue = "",
}: {
  name?: string;
  consent?: boolean;
  label?: string;
  hint?: string;
  required?: boolean;
  defaultValue?: string;
}) {
  const { t } = useI18n();
  const [value, setValue] = useState(defaultValue);
  return (
    <>
      <label>
        {label ?? t("mobile.label")}
        <input
          name={name}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="0300 1234567"
          maxLength={16}
          pattern="^(\+?92|0)?\s?3\d{2}[\s-]?\d{7}$"
          required={required}
          value={value}
          onChange={(event) => setValue(tidyPhone(event.target.value))}
        />
        <small>{hint ?? t("mobile.hint")}</small>
      </label>
      {consent && (
        <label className="check-label">
          <input name="phone_consent" type="checkbox" required />
          <span>{t("mobile.consent")}</span>
        </label>
      )}
    </>
  );
}
