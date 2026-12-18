import { notFound } from "next/navigation";
import { requireAccount } from "@/modules/accounts/session";
import { dashboardSections } from "@/modules/care/screens/registry";
import { getI18n } from "@/i18n/server";
import { featureOn, type FeatureKey } from "@/lib/brand";
import { Panel } from "@/components/care-ui";

/** Pages that belong to a feature the administrator can switch off. */
const sectionFeatures: Record<string, FeatureKey> = {
  courses: "courses",
  messages: "chat",
  family: "family",
  reviews: "reviews",
};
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
  const { text } = await getI18n();
  const definition = Object.hasOwn(dashboardSections, section)
    ? dashboardSections[section]
    : undefined;
  if (!definition?.roles.includes(account.profile.role)) notFound();
  const Screen = definition.render;
  const feature = sectionFeatures[section];
  if (feature && !featureOn(feature) && account.profile.role !== "admin")
    return (
      <Panel title="Not available right now">
        <p className="muted">
          This part of the service is switched off at the moment. Your earlier
          records are kept safe. Contact support if you need something from it.
        </p>
      </Panel>
    );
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
