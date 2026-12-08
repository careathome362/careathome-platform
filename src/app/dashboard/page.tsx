import { requireAccount } from "@/modules/accounts/session";
import { getI18n } from "@/i18n/server";
import { PatientHome } from "@/modules/home/patient-home";
import { ProviderToday } from "@/modules/home/provider-today";
import { AdminHome } from "@/modules/home/admin-home";
import { SharedSection } from "@/modules/care/screens/shared";
import { BusinessSection } from "@/modules/care/screens/business";

/** Each role's home leads with what matters now (docs/design/2026-11-23-premium-redesign.md). */
export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const query = await searchParams;
  const account = await requireAccount();
  const { text } = await getI18n(account.profile.role);
  const role = account.profile.role;
  return (
    <>
      {query.message && (
        <p className="notice" role="status">
          {text(query.message)}
        </p>
      )}
      {role === "patient" ? (
        <PatientHome account={account} />
      ) : role === "provider" ? (
        <ProviderToday account={account} />
      ) : role === "doctor" ? (
        // Optional SRS roles start on their one screen: shared reports, or the business overview.
        <SharedSection account={account} query={{}} />
      ) : role === "owner" ? (
        <BusinessSection account={account} query={{}} />
      ) : (
        <AdminHome account={account} />
      )}
    </>
  );
}
