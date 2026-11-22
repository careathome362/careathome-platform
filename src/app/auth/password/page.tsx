import { redirect } from "next/navigation";
import { ChangePasswordForm } from "@/components/security-form";
import { requireAccount } from "@/modules/accounts/session";
import { getI18n } from "@/i18n/server";
export const dynamic = "force-dynamic";
export default async function Password({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  if ((await searchParams).token) redirect("/auth/recovery");
  const { profile } = await requireAccount();
  const { t } = await getI18n(profile.role);
  return (
    <main className="page-shell">
      <section className="panel account-link-panel">
        <p className="eyebrow">{t("auth.securityEyebrow")}</p>
        <h1>{t("auth.changePasswordTitle")}</h1>
        <ChangePasswordForm />
      </section>
    </main>
  );
}
