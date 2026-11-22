import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/database/auth-server";
import { SessionEmailForm } from "@/components/email-code-forms";
import { logout } from "@/modules/accounts/actions";
import { DeliveryNotice } from "@/components/account-security";
import { getI18n } from "@/i18n/server";
export default async function EmailCodePage() {
  // Establish request-time rendering before accessing runtime credentials.
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) redirect("/auth");
  if (session.session.emailOtpVerified) redirect("/dashboard");
  const [local, domain] = session.user.email.split("@");
  const { t, rich } = await getI18n();
  return (
    <main className="page-shell">
      <section className="panel account-link-panel">
        <p className="eyebrow">{t("auth.codeEyebrow")}</p>
        <h1>{t("auth.codeTitle")}</h1>
        <p>
          {rich("auth.codeText", {
            email: (
              <strong>
                <bdi>
                  {local.slice(0, 2)}•••@{domain}
                </bdi>
              </strong>
            ),
          })}
        </p>
        <DeliveryNotice />
        <SessionEmailForm />
        <form action={logout}>
          <button className="text-link">{t("auth.otherAccount")}</button>
        </form>
      </section>
    </main>
  );
}
