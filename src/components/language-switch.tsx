"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Languages } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { setLanguage } from "@/i18n/actions";
import { languageNames } from "@/i18n/languages";

/** "اردو" in English pages, "English" in Urdu pages; saved on the device and the account. */
export function LanguageSwitch() {
  const { lang, t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const other = lang === "ur" ? "en" : "ur";
  return (
    <button
      type="button"
      className="language-switch"
      lang={other}
      title={t("language.switch")}
      disabled={pending}
      onClick={() =>
        start(async () => {
          await setLanguage(other);
          router.refresh();
        })
      }
    >
      <Languages size={16} aria-hidden="true" />
      {languageNames[other]}
    </button>
  );
}
