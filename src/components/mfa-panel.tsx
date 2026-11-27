"use client";
import { useActionState, useState } from "react";
import { useI18n } from "@/i18n/client";
import Image from "next/image";
import { mfaAction, manageMfa } from "@/modules/accounts/mfa";
import { EmailOtp } from "./email-otp";
import { PasswordField } from "./security-form";
import { SubmitButton } from "./submit-button";
export function MfaPanel({ enabled = false }: { enabled?: boolean }) {
  const { t } = useI18n();
  const [state, action] = useActionState(
    mfaAction,
    enabled ? { factor: "totp" } : {},
  );
  return (
    <form action={action}>
      <input
        type="hidden"
        name="operation"
        value={state.factor ? "verify" : "enroll"}
      />
      {!state.factor && !state.verified && (
        <label>
          Current password
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            required
            maxLength={128}
          />
        </label>
      )}
      {state.backupCodes && (
        <div className="notice">
          <p>
            {t("mfa.saveCodes")}
          </p>
          <code>{state.backupCodes.join(" · ")}</code>
        </div>
      )}
      {state.qr && (
        <Image
          unoptimized
          src={state.qr}
          width={190}
          height={190}
          alt={t("mfa.scan")}
        />
      )}
      {state.factor && (
        <>
          <input name="factor" type="hidden" value={state.factor} />
          <label>
            {t("mfa.code")}
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              minLength={6}
              maxLength={6}
              required
            />
          </label>
        </>
      )}
      {state.error && (
        <p role="alert" className="notice error">
          {state.error}
        </p>
      )}
      {state.message && (
        <p role="status" className="notice">
          {state.message}
        </p>
      )}
      {!state.verified && (
        <>
          {!state.factor && <EmailOtp purpose="mfa-enroll" />}
          <SubmitButton>
            {state.factor ? t("mfa.verify") : t("mfa.setup")}
          </SubmitButton>
        </>
      )}
    </form>
  );
}

export function MfaMaintenance() {
  const [operation, setOperation] = useState<"backup" | "disable">("backup");
  const { t } = useI18n();
  const [state, action] = useActionState(manageMfa, {});
  return (
    <details className="security-item">
      <summary>{t("mfa.changes")}</summary>
      <form action={action} className="form-stack">
        <p className="hint">
          {t("mfa.verifyFirst")}
        </p>
        <label>
          {t("mfa.action")}
          <select
            name="operation"
            value={operation}
            onChange={(e) =>
              setOperation(e.target.value as "backup" | "disable")
            }
          >
            <option value="backup">{t("mfa.replace")}</option>
            <option value="disable">
              {t("mfa.disable")}
            </option>
          </select>
        </label>
        <PasswordField />
        <EmailOtp
          key={operation}
          purpose={operation === "backup" ? "mfa-backup" : "mfa-disable"}
        />
        {state.error && (
          <p role="alert" className="notice error">
            {state.error}
          </p>
        )}
        {state.message && (
          <p role="status" className="notice">
            {state.message}
          </p>
        )}
        {state.backupCodes && (
          <div className="notice">
            <p>
              {t("mfa.savePrivately")}
            </p>
            <code>{state.backupCodes.join(" · ")}</code>
          </div>
        )}
        <SubmitButton>{t("mfa.confirm")}</SubmitButton>
      </form>
    </details>
  );
}
