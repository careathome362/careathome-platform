import Link from "next/link";
import { OtpRecoveryForm } from "@/components/email-code-forms";
import { DeliveryNotice } from "@/components/account-security";
import { getI18n } from "@/i18n/server";
export default async function RecoveryPage() {
  const { t } = await getI18n();
  return (
    <main className="page-shell">
      <section className="panel account-link-panel">
        <p className="eyebrow">{t("auth.recoveryEyebrow")}</p>
        <h1>{t("auth.recoveryTitle")}</h1>
        <p>{t("auth.recoveryIntro")}</p>
        <DeliveryNotice />
        <OtpRecoveryForm />
        <Link href="/auth" className="text-link">
          {t("auth.backToSignIn")}
        </Link>
      </section>
    </main>
  );
}
