"use client";
import { ShieldAlert } from "lucide-react";
import { useI18n } from "@/i18n/client";

/** SRS NFR-006 – NFR-008: what CareAtHome is and is not, and what to do in an emergency. */
export function SafetyNotice({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  return (
    <aside className="notice safety-notice" aria-label={t("safety.label")}>
      <ShieldAlert size={16} className="inline me-2" aria-hidden="true" />
      <strong>{t("safety.platform")}</strong>{" "}
      {!compact && t("safety.limits") + " "}
      {t("safety.emergency")}
    </aside>
  );
}
