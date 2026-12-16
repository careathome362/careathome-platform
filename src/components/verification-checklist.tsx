"use client";
import { ActionForm, Badge } from "./care-ui";
import { CredentialUpload } from "./credential-upload";
import { dateLabel, type DocumentKind } from "@/modules/verification/checklist";
import { useI18n } from "@/i18n/client";
import type { I18n } from "@/i18n/translate";
import type { MessageKey } from "@/i18n/messages/en";
import type {
  CredentialDocument,
  VerificationItem,
} from "@/modules/care/types";

function detail(t: I18n["t"], item: VerificationItem): string | null {
  if (item.status === "Needs a new copy" && item.note)
    return t("check.careTeam", { note: item.note });
  const parts: string[] = [];
  if (
    item.status === "Accepted" ||
    item.status === "Expiring soon" ||
    item.status === "Expired"
  )
    parts.push(
      dateLabel(item.expires_on)
        ? t("check.expires", { date: dateLabel(item.expires_on) })
        : t("profile.noExpiry"),
    );
  if (item.renewal_waiting) parts.push(t("check.renewal"));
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
  const { t } = useI18n();
  return (
    <ul className="stack">
      {items.map((item) => {
        const kind = item.kind as DocumentKind;
        const latest = documents.find((d) => d.id === item.credential_id);
        return (
          <li key={item.kind} className="security-item">
            <div className="security-row">
              <strong>{t(("doc:" + kind) as MessageKey)}</strong>
              <Badge status={item.status} />
            </div>
            {detail(t, item) && (
              <p className="muted text-xs mt-2">{detail(t, item)}</p>
            )}
            {mode === "provider" && (
              <details className="mt-3">
                <summary>
                  {item.status === "Missing"
                    ? t("check.upload")
                    : t("check.uploadNew")}
                </summary>
                <CredentialUpload profession={profession} initialKind={kind} />
              </details>
            )}
            {mode === "admin" && item.credential_id && (
              <div className="mt-3 stack">
                <a
                  className="text-link"
                  href={"/api/credentials/" + item.credential_id}
                >
                  {t("check.openLatest")}
                </a>
                <div className="toolbar">
                  {latest?.review_status !== "Accepted" && (
                    <ActionForm
                      op="review_document"
                      fields={{
                        p_credential: item.credential_id,
                        p_accept: "true",
                      }}
                      back={back}
                      label={t("check.accept")}
                    />
                  )}
                  <details>
                    <summary>{t("check.askNew")}</summary>
                    <ActionForm
                      op="review_document"
                      fields={{
                        p_credential: item.credential_id,
                        p_accept: "false",
                      }}
                      back={back}
                      label={t("check.sendPro")}
                    >
                      <label>
                        {t("check.reasonPro")}
                        <textarea
                          name="p_note"
                          minLength={3}
                          maxLength={500}
                          required
                        />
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
