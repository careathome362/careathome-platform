import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { requireAccount } from "@/modules/accounts/session";
import { PageHeading } from "@/components/care-ui";
import { BookingWizard } from "@/components/booking-wizard";
import { SafetyNotice } from "@/components/safety-notice";
import type { Service } from "@/modules/care/types";
import { getI18n } from "@/i18n/server";
import { z } from "zod";
export default async function NewBooking({
  searchParams,
}: {
  searchParams: Promise<{
    service?: string;
    provider?: string;
    start?: string;
    error?: string;
  }>;
}) {
  const { client, profile } = await requireAccount();
  if (profile.role !== "patient") redirect("/dashboard");
  const p = await searchParams;
  const { t, text } = await getI18n();
  const preferred = z.uuid().safeParse(p.provider).success
    ? p.provider
    : undefined;
  const [s, patient, config, contacts, pro] = await Promise.all([
    client.from("services").select("*").eq("active", true),
    client.from("patient_profiles").select("*").eq("id", profile.id).single(),
    client
      .from("settings")
      .select(
        "timezone,cancellation_cutoff_hours,decision_lead_hours,min_notice_minutes,price_band_min_percent,price_band_max_percent,open_request_minutes,patient_free_cancel_hours",
      )
      .single(),
    client.rpc("my_emergency_contacts", {}),
    preferred
      ? client.rpc("provider_profile", { p_provider: preferred })
      : Promise.resolve({ data: null }),
  ]);
  const preferredName = Array.isArray(pro.data)
    ? (pro.data[0] as { public_name?: string } | undefined)?.public_name
    : undefined;
  if (s.error || patient.error || config.error || !config.data)
    throw new Error("Unable to load booking details. Please try again.");
  return (
    <>
      <PageHeading title={t("help.bookLabel")} description={t("new.intro")} />
      {p.error && (
        <p className="notice error" role="alert">
          {text(p.error)}
        </p>
      )}
      <BookingWizard
        services={(s.data ?? []) as Service[]}
        requestKey={randomUUID()}
        address={patient.data?.address ?? ""}
        area={patient.data?.area ?? ""}
        selected={p.service}
        preferred={preferred}
        preferredName={preferredName}
        initialStart={p.start}
        timezone={config.data.timezone}
        cancellationHours={config.data.cancellation_cutoff_hours}
        minimumNoticeHours={Number(config.data.decision_lead_hours) + 1}
        openNoticeHours={Number(config.data.min_notice_minutes ?? 120) / 60}
        bandMinPercent={Number(config.data.price_band_min_percent ?? 70)}
        bandMaxPercent={Number(config.data.price_band_max_percent ?? 150)}
        openWindowMinutes={Number(config.data.open_request_minutes ?? 60)}
        freeCancelHours={Number(config.data.patient_free_cancel_hours ?? 6)}
        homePinned={patient.data?.home_lat != null}
        hasEmergencyContact={
          Array.isArray(contacts.data) && contacts.data.length > 0
        }
      >
        <section className="surface booking-next">
          <p className="eyebrow">{t("new.next")}</p>
          <h2>{t("new.nextTitle")}</h2>
          <p className="muted text-sm mt-4">{t("new.nextText")}</p>
          <p className="notice">
            {t("new.notice", {
              hours: Number(config.data.decision_lead_hours) + 1,
            })}
          </p>
          <SafetyNotice />
        </section>
      </BookingWizard>
    </>
  );
}
