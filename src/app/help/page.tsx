import Link from "next/link";
import type { Metadata } from "next";
import { SafetyNotice } from "@/components/safety-notice";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("chrome.help") };
}

export default async function Help() {
  const { t, rich } = await getI18n();
  const questions: { q: string; a: React.ReactNode }[] = [
    {
      q: t("help.q1"),
      a: rich("help.a1", { book: <strong>{t("help.bookLabel")}</strong> }),
    },
    { q: t("help.q2"), a: t("help.a2") },
    { q: t("help.q3"), a: t("help.a3") },
    { q: t("help.q4"), a: t("help.a4") },
    { q: t("help.q5"), a: t("help.a5") },
    {
      q: t("help.q6"),
      a: rich("help.a6", {
        privacy: (
          <Link className="text-link" href="/privacy">
            {t("help.privacyLink")}
          </Link>
        ),
      }),
    },
    { q: t("help.q7"), a: t("help.a7") },
  ];
  return (
    <main className="page-shell">
      <div className="page-title">
        <p className="eyebrow">{t("help.eyebrow")}</p>
        <h1>{t("help.heading")}</h1>
        <p>{t("help.intro")}</p>
      </div>
      <SafetyNotice />
      <section className="surface stack mt-5" aria-label={t("help.faq")}>
        {questions.map(({ q, a }) => (
          <details className="security-item" key={q}>
            <summary>
              <strong>{q}</strong>
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <section className="surface mt-5">
        <h2>{t("help.contactTitle")}</h2>
        <p className="muted mt-4">
          {rich("help.contactText", {
            support: (
              <Link className="text-link" href="/dashboard/support">
                {t("common.helpSupport")}
              </Link>
            ),
          })}
        </p>
        <p className="muted mt-4">
          {rich("help.newText", {
            create: (
              <Link className="text-link" href="/auth?mode=register">
                {t("help.createLink")}
              </Link>
            ),
          })}
        </p>
      </section>
    </main>
  );
}
