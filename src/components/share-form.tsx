"use client";
import { useActionState, useState } from "react";
import { useI18n } from "@/i18n/client";
import { createShare } from "@/modules/care/actions";
import { SubmitButton } from "@/components/submit-button";
export function ShareForm({ report }: { report: string }) {
  const [state, action] = useActionState(createShare, {});
    const [copied, setCopied] = useState(false);
  const { t, text } = useI18n();
  return (
    <form action={action} className="form-stack">
      <input type="hidden" name="report" value={report} />
      <label>
        {t("share.expiresAfter")}
        <select name="days">
          <option value="1">{t("share.day")}</option>
          <option value="7">{t("share.week")}</option>
          <option value="30">{t("share.month")}</option>
        </select>
      </label>
      <p className="hint">
        {t("share.hint")}
      </p>
      <SubmitButton>{t("share.create")}</SubmitButton>
      {state.error && (
        <p role="alert" className="feedback error">
                    {text(state.error)}
        </p>
      )}
      {state.url && (
        <div className="share-result">
          <label>
            {t("share.yourLink")}
            <input readOnly value={state.url} />
          </label>
          <button
            type="button"
            className="text-button"
            onClick={async () => {
              await navigator.clipboard.writeText(state.url!);
              setCopied(true);
            }}
          >
            {copied ? t("share.copied") : t("share.copy")}
          </button>
        </div>
      )}
    </form>
  );
}
