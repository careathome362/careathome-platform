import { ActionForm, Badge } from "./care-ui";
import { CredentialUpload } from "./credential-upload";
import { dateLabel, kindLabels, type DocumentKind } from "@/modules/verification/checklist";
import type { CredentialDocument, VerificationItem } from "@/modules/care/types";

function detail(item: VerificationItem): string | null {
  if (item.status === "Needs a new copy" && item.note) return `Care team: “${item.note}”`;
  const parts: string[] = [];
  if (item.status === "Accepted" || item.status === "Expiring soon" || item.status === "Expired")
    parts.push(dateLabel(item.expires_on) ? `Expires ${dateLabel(item.expires_on)}` : "No expiry");
  if (item.renewal_waiting) parts.push("New copy waiting for review");
  return parts.length ? parts.join(" · ") : null;
}

/**
 * The checklist rows. Professionals get an upload per item; administrators open each document and
 * accept it or ask for a new copy with a reason.
 */
export function VerificationChecklist({
  items,
  profession,
  mode,
  back,
  documents = [],
}: {
  items: VerificationItem[];
  profession: string;
  mode: "provider" | "admin";
  back: string;
  documents?: CredentialDocument[];
}) {
  return (
    <ul className="stack">
      {items.map((item) => {
        const kind = item.kind as DocumentKind;
        const latest = documents.find((d) => d.id === item.credential_id);
        return (
          <li key={item.kind} className="security-item">
            <div className="security-row">
              <strong>{kindLabels[kind] ?? item.kind}</strong>
              <Badge status={item.status} />
            </div>
            {detail(item) && <p className="muted text-xs mt-2">{detail(item)}</p>}
            {mode === "provider" && (
              <details className="mt-3">
                <summary>{item.status === "Missing" ? "Upload" : "Upload a new copy"}</summary>
                <CredentialUpload profession={profession} initialKind={kind} />
              </details>
            )}
            {mode === "admin" && item.credential_id && (
              <div className="mt-3 stack">
                <a className="text-link" href={"/api/credentials/" + item.credential_id}>
                  Open the latest copy ↗
                </a>
                <div className="toolbar">
                  {latest?.review_status !== "Accepted" && (
                    <ActionForm
                      op="review_document"
                      fields={{ p_credential: item.credential_id, p_accept: "true" }}
                      back={back}
                      label="Accept"
                    />
                  )}
                  <details>
                    <summary>Ask for a new copy</summary>
                    <ActionForm
                      op="review_document"
                      fields={{ p_credential: item.credential_id, p_accept: "false" }}
                      back={back}
                      label="Send to the professional"
                    >
                      <label>
                        Reason the professional will see
                        <textarea name="p_note" minLength={3} maxLength={500} required />
                      </label>
                    </ActionForm>
                  </details>
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
