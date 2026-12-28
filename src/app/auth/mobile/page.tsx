import { redirect } from "next/navigation";
import { requireAccount } from "@/modules/accounts/session";
import { getI18n } from "@/i18n/server";
import { RequiredMobileForm } from "@/components/required-mobile-form";
import { logout } from "@/modules/accounts/actions";

/** One-time screen for accounts without a mobile number (made before it was required, or with Google). */
export default async function RequiredMobilePage() {
  const { client } = await requireAccount();
  const { data } = await client.rpc("mobile_needed", {});
  if ((data as unknown) !== true) redirect("/dashboard");
  const { t } = await getI18n();
  return (
    <main className="page-shell">
      <section className="panel account-link-panel">
        <p className="eyebrow">{t("auth.codeEyebrow")}</p>
        <h1>{t("mobile.requiredTitle")}</h1>
        <p>{t("mobile.requiredText")}</p>
        <RequiredMobileForm />
        <form action={logout}>
          <button className="text-link">{t("auth.otherAccount")}</button>
        </form>
      </section>
    </main>
  );
}
