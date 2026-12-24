import { cookies, headers } from "next/headers";
import { authenticationPool, getAuth } from "@/lib/database/auth-server";
import { isPhoneOnlyEmail, maskPhone } from "@/lib/phone";
import { smsOffered } from "@/modules/sms/send";
import type { CodeChannelOption } from "@/components/email-code-forms";
import { redirect } from "next/navigation";
import { SessionEmailForm } from "@/components/email-code-forms";
import { logout } from "@/modules/accounts/actions";
import { DeliveryNotice } from "@/components/account-security";
import { getI18n } from "@/i18n/server";
export default async function EmailCodePage({
  searchParams,
}: {
  searchParams: Promise<{ via?: string }>;
}) {
  // Establish request-time rendering before accessing runtime credentials.
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) redirect("/auth");
  if (session.session.emailOtpVerified) redirect("/dashboard");
  const [local, domain] = session.user.email.split("@");
  const { t, rich } = await getI18n();
  // Where the code can go: the email (unless the account has none) and the mobile number
  // (not for administrators, and only while SMS is working).
  const pool = authenticationPool();
  const user = (
    await pool.query<{ phoneNumber: string | null; role: string }>(
      'select u."phoneNumber",p.role from public.identity_users u join public.profiles p on p.id=u.id where u.id=$1',
      [session.user.id],
    )
  ).rows[0];
  const hasEmail = !isPhoneOnlyEmail(session.user.email);
  const options: CodeChannelOption[] = [];
  if (hasEmail)
    options.push({
      channel: "email",
      masked: `${local.slice(0, 2)}•••@${domain}`,
    });
  if (
    user?.phoneNumber &&
    user.role !== "admin" &&
    (!hasEmail || (await smsOffered(pool)))
  )
    options.push({ channel: "sms", masked: maskPhone(user.phoneNumber) });
  const asked =
    (await searchParams).via ?? (await cookies()).get("careathome_via")?.value;
  const initial = asked === "sms" ? "sms" : "email";
  return (
    <main className="page-shell">
      <section className="panel account-link-panel">
        <p className="eyebrow">{t("auth.codeEyebrow")}</p>
        <h1>{t("auth.codeTitle")}</h1>
        <p>
          {options.length > 1
            ? t("auth.codeTextChoose")
            : rich("auth.codeText", {
                email: (
                  <strong>
                    <bdi>{options[0]?.masked}</bdi>
                  </strong>
                ),
              })}
        </p>
        <DeliveryNotice />
        <SessionEmailForm options={options} initial={initial} />
        <form action={logout}>
          <button className="text-link">{t("auth.otherAccount")}</button>
        </form>
      </section>
    </main>
  );
}
