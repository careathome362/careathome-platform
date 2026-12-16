"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  prepareCredential,
  finishCredential,
} from "@/modules/care/credential-actions";
import {
  dateRule,
  requiredKinds,
  type DocumentKind,
} from "@/modules/verification/checklist";
import { useI18n } from "@/i18n/client";
import type { MessageKey } from "@/i18n/messages/en";

/** Uploads one checklist item privately, asking only for the date that item needs. */
export function CredentialUpload({
  profession,
  initialKind,
}: {
  profession: string;
  initialKind?: DocumentKind;
}) {
  const kinds: DocumentKind[] = [...requiredKinds(profession), "other"];
  const [kind, setKind] = useState<DocumentKind>(
    initialKind && kinds.includes(initialKind) ? initialKind : kinds[0],
  );
  const [lifetime, setLifetime] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const router = useRouter();
  const { t, text } = useI18n();
  const kindName = (k: DocumentKind) => t(("doc:" + k) as MessageKey);
  const rule = dateRule(kind);
  // The clinic day in Pakistan, not the UTC date (which lags by a day from midnight to 5 AM).
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
  }).format(new Date());
  return (
    <form
      className="form-stack"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const file = data.get("document");
        if (!(file instanceof File)) return;
        setBusy(true);
        setMessage(t("upload.preparing"));
        try {
          const prepared = await prepareCredential({
            type: file.type,
            size: file.size,
          });
          if ("error" in prepared) throw new Error(text(prepared.error));
          setMessage(t("upload.uploading"));
          const response = await fetch(prepared.url, {
            method: "PUT",
            body: file,
            signal: AbortSignal.timeout(90_000),
            headers: { "Content-Type": file.type, "If-None-Match": "*" },
          });
          if (!response.ok) throw new Error(t("upload.failed"));
          setMessage(t("upload.checking"));
          const result = await finishCredential({
            path: prepared.path,
            kind,
            label: kind === "other" ? String(data.get("label") ?? "") : "",
            expiry: lifetime ? "" : String(data.get("expires_on") ?? ""),
            issued: String(data.get("issued_on") ?? ""),
          });
          if (result.error) throw new Error(text(result.error));
          setMessage(t("upload.submitted", { kind: kindName(kind) }));
          form.reset();
          setLifetime(false);
          router.refresh();
        } catch (error) {
          setMessage(
            error instanceof Error && error.name === "TimeoutError"
              ? t("upload.timeout")
              : error instanceof Error
                ? error.message
                : t("upload.failedRetry"),
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        {t("upload.document")}
        <select
          name="kind"
          value={kind}
          onChange={(e) => {
            setKind(e.target.value as DocumentKind);
            setLifetime(false);
          }}
          disabled={busy}
        >
          {kinds.map((k) => (
            <option key={k} value={k}>
              {kindName(k)}
            </option>
          ))}
        </select>
      </label>
      {kind === "other" && (
        <label>
          {t("upload.label")}
          <input
            name="label"
            placeholder={t("upload.labelExample")}
            minLength={3}
            maxLength={100}
            required
            disabled={busy}
          />
        </label>
      )}
      {rule === "issued" && (
        <label>
          {t("upload.issueDate")}
          <input
            name="issued_on"
            type="date"
            max={today}
            required
            disabled={busy}
          />
          <small className="muted">{t("upload.issueHint")}</small>
        </label>
      )}
      {(rule === "expiry" ||
        rule === "expiry-or-lifetime" ||
        rule === "optional-expiry") && (
        <label>
          {rule === "optional-expiry"
            ? t("upload.expiryIfPrinted")
            : t("upload.expiry")}
          <input
            name="expires_on"
            type="date"
            min={today}
            required={
              rule === "expiry" || (rule === "expiry-or-lifetime" && !lifetime)
            }
            disabled={busy || lifetime}
          />
        </label>
      )}
      {rule === "expiry-or-lifetime" && (
        <label className="check-label">
          <input
            type="checkbox"
            checked={lifetime}
            onChange={(e) => setLifetime(e.target.checked)}
            disabled={busy}
          />
          {t("upload.lifetime")}
        </label>
      )}
      <label>
        {t("upload.file")}
        <input
          name="document"
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          required
          disabled={busy}
        />
      </label>
      <Button type="submit" disabled={busy}>
        {busy ? t("upload.uploadingButton") : t("upload.submit")}
      </Button>
      {message && (
        <p role="status" className="muted text-sm mt-3">
          {message}
        </p>
      )}
    </form>
  );
}
