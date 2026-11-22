import { AccountLink } from "@/components/account-link";
import { getI18n } from "@/i18n/server";
export default async function EmailChangePage() {
  const { t } = await getI18n();
  return (
    <main className="page-shell">
      <section className="panel account-link-panel">
        <p className="eyebrow">{t("auth.securityEyebrow")}</p>
        <h1>{t("auth.newEmailTitle")}</h1>
        <p className="muted">{t("auth.newEmailText")}</p>
        <AccountLink kind="email" />
      </section>
    </main>
  );
}
