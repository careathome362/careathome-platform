"use client";
import { startTransition, useActionState, useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "./ui/button";
import { EmailOtp } from "./email-otp";
import type { OtpPurpose } from "@/modules/accounts/otp";
import {
  changeOwnPassword,
  type SecurityState,
} from "@/modules/accounts/security-actions";
import { useI18n } from "@/i18n/client";

export function PasswordField({
  name = "current_password",
  label: givenLabel,
  newPassword = false,
}: {
  name?: string;
  label?: string;
  newPassword?: boolean;
}) {
  const { t } = useI18n();
  const label = givenLabel ?? t("sec.currentPassword");
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <div className="password-control">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={newPassword ? "new-password" : "current-password"}
          minLength={newPassword ? 12 : undefined}
          maxLength={128}
          required
        />
        <button
          type="button"
          className="icon-button"
          aria-label={t(visible ? "sec.hide" : "sec.show", {
            label: label.toLowerCase(),
          })}
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );
}
export function SecurityForm({
  action,
  children,
  label,
  id,
  otp,
}: {
  action: (state: SecurityState, form: FormData) => Promise<SecurityState>;
  children: React.ReactNode;
  label: string;
  id?: string;
  otp?: OtpPurpose;
}) {
  const [state, submit, pending] = useActionState(action, {});
  const { t, text } = useI18n();
  return (
    <form
      action={submit}
      onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        startTransition(() => submit(values));
      }}
      id={id}
      className="form-stack"
      aria-busy={pending}
    >
      {children}
      {otp && <EmailOtp purpose={otp} />}
      {state.error && (
        <p role="alert" className="notice error">
          {text(state.error)}
        </p>
      )}
      {state.message && (
        <p role="status" className="notice">
          {text(state.message)}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? t("sec.verifying") : label}
      </Button>
    </form>
  );
}
export function ChangePasswordForm() {
  const { t } = useI18n();
  return (
    <SecurityForm
      action={changeOwnPassword}
      label={t("sec.changePassword")}
      otp="password"
    >
      <p className="hint">{t("sec.passwordHint")}</p>
      <PasswordField />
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
    </SecurityForm>
  );
}
