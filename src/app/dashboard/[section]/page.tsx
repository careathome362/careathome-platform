import { notFound } from "next/navigation";
import { requireAccount } from "@/modules/accounts/session";
import { dashboardSections } from "@/modules/care/screens/registry";
import { getI18n } from "@/i18n/server";
export default async function Section({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { section } = await params;
  const query = await searchParams;
    const account = await requireAccount();
  const { text } = await getI18n(account.profile.role);
  const definition = Object.hasOwn(dashboardSections, section)
    ? dashboardSections[section]
    : undefined;
  if (!definition?.roles.includes(account.profile.role)) notFound();
  const Screen = definition.render;
  return (
    <>
      {query.message && (
        <p className="notice" role="status">
                    {text(query.message)}
        </p>
      )}
      {query.error && (
        <p className="notice error" role="alert">
                    {text(query.error)}
        </p>
      )}
      <Screen account={account} query={query} />
    </>
  );
}
