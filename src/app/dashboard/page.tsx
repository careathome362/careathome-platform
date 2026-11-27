import { requireAccount } from "@/modules/accounts/session";
import { getI18n } from "@/i18n/server";
import { PatientHome } from "@/modules/home/patient-home";
import { ProviderToday } from "@/modules/home/provider-today";
import { AdminHome } from "@/modules/home/admin-home";

/** Each role's home leads with what matters now (docs/design/2026-11-23-premium-redesign.md). */
export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const query = await searchParams;
  const account = await requireAccount();
  const { text } = await getI18n(account.profile.role);
  return (
    <>
      {query.message && (
        <p className="notice" role="status">
          {text(query.message)}
        </p>
      )}
      {account.profile.role === "patient" ? (
        <PatientHome account={account} />
      ) : account.profile.role === "provider" ? (
        <ProviderToday account={account} />
      ) : (
        <AdminHome account={account} />
      )}
    </>
  );
}
