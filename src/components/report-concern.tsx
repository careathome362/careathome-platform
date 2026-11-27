"use client";
import { ActionForm } from "@/components/care-ui";
import { concernCategories } from "@/modules/concerns/categories";
import { useI18n } from "@/i18n/client";
import type { MessageKey } from "@/i18n/messages/en";

/** "Report a concern" about a visit, a care course or a chat (SRS FR-041, NFR-010). */
export function ReportConcern({
  booking,
  course,
  thread,
  back,
    label,
}: {
  booking?: string;
  course?: string;
  thread?: string;
  back: string;
    label?: string;
}) {
  const { t } = useI18n();
  return (
    <details className="security-item">
      <summary>{label ?? t("concern.report")}</summary>
      <ActionForm
        op="report_concern"
        fields={{
          p_booking: booking ?? "",
          p_course: course ?? "",
          p_thread: thread ?? "",
        }}
        back={back}
        label={t("concern.send")}
        variant="outline"
      >
        <label>
          {t("concern.about")}
          <select name="p_category" required defaultValue="">
            <option value="" disabled>
              {t("concern.choose")}
            </option>
            {concernCategories.map((category) => (
              <option key={category} value={category}>
                {t(("cat:" + category) as MessageKey)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("concern.happened")}
          <textarea
            name="p_description"
            minLength={10}
            maxLength={2000}
            rows={4}
            dir="auto"
            required
          />
        </label>
        <p className="hint">
          {t("concern.note")}
        </p>
      </ActionForm>
    </details>
  );
}
