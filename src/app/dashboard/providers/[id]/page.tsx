import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAccount } from "@/modules/accounts/session";
import { ActionForm, Badge, PageHeading, Panel } from "@/components/care-ui";
import { VerificationChecklist } from "@/components/verification-checklist";
import { dateTime } from "@/lib/format";
import {
  councilFor,
  dateLabel,
  registerLinks,
} from "@/modules/verification/checklist";
import type {
  CredentialDocument,
  VerificationItem,
} from "@/modules/care/types";

type Registration = {
  cnic: string;
  council: "PNMC" | "AHPC";
  registration_number: string;
  number_checked_at: string | null;
  cnic_checked_at: string | null;
};

/** One professional's verification for administrators: registration, checks, documents and the decision. */
export default async function ProviderReview({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ message?: string; error?: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const q = await searchParams;
  const { client, profile } = await requireAccount();
  if (profile.role !== "admin") notFound();
  const [{ data: config }, { data: provider }] = await Promise.all([
    client.from("settings").select("timezone").single(),
    client.from("provider_profiles").select("*").eq("id", id).maybeSingle(),
  ]);
  if (!provider) notFound();
  const tz = config?.timezone ?? "Asia/Karachi";
  // Opening this page records one audited view of the registration details.
  const [registration, checklist, docs, history] = await Promise.all([
    client.rpc("registration_for", { p_provider: id }),
    client.rpc("verification_checklist", { p_provider: id }),
    client
      .from("credentials")
      .select("*")
      .eq("provider_id", id)
      .order("created_at", { ascending: false }),
    client
      .from("verification_history")
      .select("*")
      .eq("provider_id", id)
      .order("created_at", { ascending: false }),
  ]);
  const reg = ((Array.isArray(registration.data) ? registration.data : [])[0] ??
    null) as Registration | null;
  const items = (
    Array.isArray(checklist.data) ? checklist.data : []
  ) as VerificationItem[];
  const documents = (docs.data ?? []) as CredentialDocument[];
  const others = documents.filter((d) => d.kind === "other");
  const council = councilFor(provider.profession);
  const link = registerLinks[council];
  const back = "/dashboard/providers/" + id;
  const tick = (item: "number" | "cnic", label: string, at: string | null) => (
    <div className="security-item">
      <div className="security-row">
        <strong>{label}</strong>
        <Badge
          status={at ? "Accepted" : "Waiting for review"}
          label={at ? "Checked" : "Not checked"}
        />
      </div>
      {at && <small className="muted">Checked {dateTime(at, tz)}</small>}
      <ActionForm
        op="check_registration"
        fields={{
          p_provider: id,
          p_item: item,
          p_checked: at ? "false" : "true",
        }}
        back={back}
        label={at ? "Clear this check" : "Mark as checked"}
        variant={at ? "outline" : "default"}
      />
    </div>
  );
  return (
    <>
      <Link href="/dashboard/providers" className="text-link mb-5">
        ← All professionals
      </Link>
      {q.message && (
        <p className="notice" role="status">
          {q.message}
        </p>
      )}
      {q.error && (
        <p className="notice error" role="alert">
          {q.error}
        </p>
      )}
      <PageHeading
        eyebrow={"VERIFICATION · " + council}
        title={provider.public_name || "New application"}
        description={`${provider.profession} · ${provider.experience_years} years’ experience · ${provider.areas?.join(", ") || "no service areas"}`}
        action={<Badge status={provider.verification} />}
      />
      <div className="detail-grid">
        <div className="stack">
          <Panel
            title="Registration details"
            description="Viewing these is recorded in the audit log."
          >
            {reg ? (
              <div className="stack">
                <dl className="detail-list">
                  <div>
                    <dt>CNIC</dt>
                    <dd>{reg.cnic}</dd>
                  </div>
                  <div>
                    <dt>{council} registration number</dt>
                    <dd>
                      {reg.registration_number}
                      <small className="block">
                        {link ? (
                          <a
                            className="text-link"
                            href={link}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Check on {council} ↗
                          </a>
                        ) : (
                          `Check on the ${council} portal`
                        )}
                        {council === "PNMC" && " · search by the CNIC above"}
                      </small>
                    </dd>
                  </div>
                </dl>
                {tick(
                  "number",
                  "Registration number checked on the council register",
                  reg.number_checked_at,
                )}
                {tick(
                  "cnic",
                  "CNIC number matches the CNIC photos",
                  reg.cnic_checked_at,
                )}
              </div>
            ) : (
              <p className="muted">
                The professional has not entered their CNIC and registration
                number yet.
              </p>
            )}
          </Panel>
          <Panel title="Checklist">
            <VerificationChecklist
              items={items}
              profession={provider.profession}
              mode="admin"
              back={back}
              documents={documents}
            />
          </Panel>
          {others.length > 0 && (
            <Panel title="Other documents">
              {others.map((d) => (
                <div key={d.id} className="activity-item">
                  <div>
                    <a className="text-link" href={"/api/credentials/" + d.id}>
                      {d.label} ↗
                    </a>
                    <small>
                      {dateLabel(d.expires_on)
                        ? "Expires " + dateLabel(d.expires_on)
                        : "No expiry"}{" "}
                      · {d.review_status}
                    </small>
                  </div>
                </div>
              ))}
            </Panel>
          )}
        </div>
        <div className="stack">
          {provider.verification !== "Rejected" && (
            <Panel title="Decision">
              <ActionForm
                op="verify"
                fields={{ p_provider: id }}
                back={back}
                label="Save decision"
              >
                <label>
                  Decision
                  <select name="p_status">
                    {(provider.verification === "Verified"
                      ? ["Suspended"]
                      : provider.verification === "Pending"
                        ? ["Verified", "Resubmission Required", "Rejected"]
                        : provider.verification === "Resubmission Required"
                          ? ["Rejected"]
                          : ["Verified"]
                    ).map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Review reason
                  <textarea
                    name="p_reason"
                    minLength={3}
                    maxLength={500}
                    required
                  />
                </label>
                <small>
                  Approval needs a complete profile and service, every checklist
                  item accepted and current, and both registration checks.
                  Suspending a professional releases future confirmed visits for
                  reassignment.
                </small>
              </ActionForm>
            </Panel>
          )}
          <Panel title="Verification history">
            {(history.data ?? []).map((x) => (
              <div className="activity-item" key={x.id}>
                <i />
                <div>
                  <Badge status={x.status} />
                  <p>{x.reason}</p>
                  <small>{dateTime(x.created_at, tz)}</small>
                </div>
              </div>
            ))}
          </Panel>
        </div>
      </div>
    </>
  );
}
