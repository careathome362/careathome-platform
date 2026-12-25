import Link from "next/link";
import { Smartphone, ArrowUpRight } from "lucide-react";
import { getI18n } from "@/i18n/server";
import type { SectionProps } from "@/modules/care/screens/types";
import { authenticationPool } from "@/lib/database/auth-server";
import { phoneSignInOn } from "@/modules/sms/send";

/**
 * Home card: "Add your mobile number". Optional for patients (gives a second way to get codes);
 * nurses and physiotherapists need it before approval.
 */
export async function MobileNumberCard({
  account,
}: {
  account: SectionProps["account"];
}) {
  const { client, profile } = account;
  if (profile.role === "admin") return null;
  if (!(await phoneSignInOn(authenticationPool()).catch(() => false)))
    return null;
  const { data } = await client.rpc("my_phone_status", {});
  const status = (Array.isArray(data) ? data[0] : data) as
    { verified?: boolean } | null | undefined;
  if (!status || status.verified) return null;
  const { t } = await getI18n();
  return (
    <Link
      className="request-callout mb-5 flex items-center gap-3"
      href="/dashboard/settings#mobile-number"
    >
      <Smartphone size={20} aria-hidden="true" />
      <span>
        {profile.role === "provider"
          ? t("home.mobilePro")
          : t("home.mobilePatient")}
      </span>
      <ArrowUpRight size={16} className="ms-auto" aria-hidden="true" />
    </Link>
  );
}
