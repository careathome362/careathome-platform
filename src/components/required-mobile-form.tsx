"use client";
import { useActionState } from "react";
import { Button } from "./ui/button";
import { MobileField } from "./mobile-field";
import { saveRequiredMobile } from "@/modules/accounts/phone-actions";
import { useI18n } from "@/i18n/client";

export function RequiredMobileForm() {
  const { t, text } = useI18n();
  const [state, submit, pending] = useActionState(saveRequiredMobile, {});
  return (
    <form action={submit} className="form-stack" aria-busy={pending}>
      <MobileField name="p_phone" />
      {state.error && (
        <p role="alert" className="notice error">
          {text(state.error)}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {t("mobile.save")}
      </Button>
    </form>
  );
}
