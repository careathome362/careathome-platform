import { liveMode } from "@/lib/app-mode";
import Link from "next/link";
import type { Metadata } from "next";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("chrome.privacy") };
}

export default async function Privacy() {
  const { t, rich } = await getI18n();
  const sections: { h: string; body: React.ReactNode }[] = [
    ...(liveMode
      ? []
      : [{ h: t("privacy.demoTitle"), body: t("privacy.demoText") }]),
    {
      h: t("privacy.collectTitle"),
      body: (
        <ul className="list-disc ps-5">
          <li>{t("privacy.collectEveryone")}</li>
          <li>{t("privacy.collectPatients")}</li>
          <li>{t("privacy.collectPros")}</li>
          <li>{t("privacy.collectGoogle")}</li>
          <li>{t("privacy.collectPasskeys")}</li>
        </ul>
      ),
    },
    { h: t("privacy.whyTitle"), body: t("privacy.whyText") },
    { h: t("privacy.whoTitle"), body: t("privacy.whoText") },
    { h: t("privacy.locationTitle"), body: t("privacy.locationText") },
    { h: t("privacy.familyTitle"), body: t("privacy.familyText") },
    { h: t("privacy.paymentsTitle"), body: t("privacy.paymentsText") },
    { h: t("privacy.protectTitle"), body: t("privacy.protectText") },
    { h: t("privacy.keepTitle"), body: t("privacy.keepText") },
    {
      h: t("privacy.questionsTitle"),
      body: rich("privacy.questionsText", {
        support: (
          <Link className="text-link" href="/dashboard/support">
            {t("common.helpSupport")}
          </Link>
        ),
        help: (
          <Link className="text-link" href="/help">
            {t("privacy.helpLink")}
          </Link>
        ),
      }),
    },
  ];
  return (
    <main className="page-shell">
      <div className="page-title">
        <p className="eyebrow">{t("privacy.eyebrow")}</p>
        <h1>{t("privacy.heading")}</h1>
        <p>{t("privacy.intro")}</p>
      </div>
      <section className="surface stack">
        {sections.map(({ h, body }) => (
          <div key={h}>
            <h2>{h}</h2>
            <div className="muted mt-2">{body}</div>
          </div>
        ))}
      </section>
    </main>
  );
}
