import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { requireAccount } from "@/modules/accounts/session";
import { PageHeading } from "@/components/care-ui";
import { BookingWizard } from "@/components/booking-wizard";
import type { Service } from "@/modules/care/types";
export default async function NewBooking({
  searchParams,
}: {
  searchParams: Promise<{
    service?: string;
    provider?: string;
    error?: string;
  }>;
}) {
  const { client, profile } = await requireAccount();
  if (profile.role !== "patient") redirect("/dashboard");
  const p = await searchParams;
  const [s, patient, config] = await Promise.all([
    client.from("services").select("*").eq("active", true),
    client.from("patient_profiles").select("*").eq("id", profile.id).single(),
    client
      .from("settings")
      .select("timezone,cancellation_cutoff_hours,decision_lead_hours")
      .single(),
  ]);
  if (s.error || patient.error || config.error || !config.data)
    throw new Error("Unable to load booking details. Please try again.");
  return (
    <>
      <PageHeading
        title="Book a home visit"
        description="Choose your care, tell us when and where, then review your request."
      />
      {p.error && (
        <p className="notice error" role="alert">
          {p.error}
        </p>
      )}
      <div className="detail-grid">
        <BookingWizard
          services={(s.data ?? []) as Service[]}
          requestKey={randomUUID()}
          address={patient.data?.address ?? ""}
          area={patient.data?.area ?? ""}
          selected={p.service}
          preferred={p.provider}
          timezone={config.data.timezone}
          cancellationHours={config.data.cancellation_cutoff_hours}
          minimumNoticeHours={Number(config.data.decision_lead_hours) + 1}
        />
        <aside className="surface">
          <p className="eyebrow">WHAT HAPPENS NEXT</p>
          <h2>You choose. They confirm.</h2>
          <p className="muted text-sm mt-4">
            Your chosen professional accepts or declines. If they can&apos;t,
            your care team helps you find someone else.
          </p>
          <p className="notice">
            Book at least {Number(config.data.decision_lead_hours) + 1} hours
            ahead. A visit is confirmed only once a professional accepts it.
          </p>
          <p className="muted text-xs">
            Need something urgent? This service is not for emergencies. Contact
            your local emergency service.
          </p>
        </aside>
      </div>
    </>
  );
}
