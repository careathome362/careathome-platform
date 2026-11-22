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
  kindLabels,
  requiredKinds,
  type DocumentKind,
} from "@/modules/verification/checklist";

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
  const rule = dateRule(kind);
  const today = new Date().toISOString().slice(0, 10);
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
        setMessage("Preparing your private upload…");
        try {
          const prepared = await prepareCredential({
            type: file.type,
            size: file.size,
          });
          if ("error" in prepared) throw new Error(prepared.error);
          setMessage("Uploading your document securely…");
          const response = await fetch(prepared.url, {
            method: "PUT",
            body: file,
            signal: AbortSignal.timeout(90_000),
            headers: { "Content-Type": file.type, "If-None-Match": "*" },
          });
          if (!response.ok)
            throw new Error(
              "Upload failed. Check your connection and try again.",
            );
          setMessage("Checking your document…");
          const result = await finishCredential({
            path: prepared.path,
            kind,
            label: kind === "other" ? String(data.get("label") ?? "") : "",
            expiry: lifetime ? "" : String(data.get("expires_on") ?? ""),
            issued: String(data.get("issued_on") ?? ""),
          });
          if (result.error) throw new Error(result.error);
          setMessage(`${kindLabels[kind]} submitted for review.`);
          form.reset();
          setLifetime(false);
          router.refresh();
        } catch (error) {
          setMessage(
            error instanceof Error && error.name === "TimeoutError"
              ? "Upload timed out. Check your connection and try again."
              : error instanceof Error
                ? error.message
                : "Upload failed. Please try again.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Document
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
              {kindLabels[k]}
            </option>
          ))}
        </select>
      </label>
      {kind === "other" && (
        <label>
          Document label
          <input
            name="label"
            placeholder="e.g. Training certificate"
            minLength={3}
            maxLength={100}
            required
            disabled={busy}
          />
        </label>
      )}
      {rule === "issued" && (
        <label>
          Issue date
          <input name="issued_on" type="date" max={today} required disabled={busy} />
          <small className="muted">Must be issued within the last 12 months.</small>
        </label>
      )}
      {(rule === "expiry" || rule === "expiry-or-lifetime" || rule === "optional-expiry") && (
        <label>
          Expiry date{rule === "optional-expiry" ? " (if printed)" : ""}
          <input
            name="expires_on"
            type="date"
            min={today}
            required={rule === "expiry" || (rule === "expiry-or-lifetime" && !lifetime)}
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
          Lifetime CNIC (no expiry date)
        </label>
      )}
      <label>
        PDF, JPEG or PNG · up to 5 MB
        <input
          name="document"
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          required
          disabled={busy}
        />
      </label>
      <Button type="submit" disabled={busy}>
        {busy ? "Uploading…" : "Upload document"}
      </Button>
      {message && (
        <p role="status" className="muted text-sm mt-3">
          {message}
        </p>
      )}
    </form>
  );
}
