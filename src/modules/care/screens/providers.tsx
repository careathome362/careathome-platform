import { authenticationPool } from "@/lib/database/auth-server";
import { phoneSignInOn } from "@/modules/sms/send";
import { shownPhone } from "@/lib/phone";
import Link from "next/link";
import {
  PageHeading,
  Panel,
  Badge,
  ActionForm,
  Avatar,
  Empty,
} from "@/components/care-ui";
import { dateTime } from "@/lib/format";
import { checklistSummary } from "@/modules/verification/checklist";
import type { CredentialDocument } from "../types";
import type { SectionProps } from "./types";

export async function ProvidersSection({ account, query }: SectionProps) {
  const { client } = account;
  const { data: config } = await client.from("settings").select("*").single();
  const tz = config?.timezone ?? "Asia/Karachi";

  const [p, c, h, phones] = await Promise.all([
    client
      .from("provider_profiles")
      .select("*")
      .order("created_at", { ascending: false }),
    client.from("credentials").select("*"),
    client
      .from("verification_history")
      .select("*")
      .order("created_at", { ascending: false }),
    client.rpc("providers_phone_verified", {}),
  ]);
  const phoneOn = await phoneSignInOn(authenticationPool()).catch(() => false);
  const { data: phoneRows } = await client.rpc("admin_account_phones", {});
  const phoneOf = new Map(
    (
      (Array.isArray(phoneRows) ? phoneRows : []) as {
        user_id: string;
        phone: string;
      }[]
    ).map((r) => [r.user_id, r.phone]),
  );
  // Approval needs a verified mobile number (migration 059).
  const phoneVerified = new Set(
    (
      (Array.isArray(phones.data) ? phones.data : []) as {
        provider_id: string;
        verified: boolean;
      }[]
    )
      .filter((row) => row.verified)
      .map((row) => row.provider_id),
  );
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(
    new Date(),
  );
  const documents = (c.data ?? []) as CredentialDocument[];
  const documentsOf = (id: string) =>
    documents.filter((d) => d.provider_id === id);
  const needsReview = (x: Record<string, unknown>) =>
    x.verification === "Pending" ||
    documentsOf(String(x.id)).some((d) => d.review_status === "Waiting");
  const providers = (p.data ?? []).filter((p) =>
    !query.status
      ? true
      : query.status === "Needs review"
        ? needsReview(p)
        : p.verification === query.status,
  );
  return (
    <>
      <PageHeading
        title="Care professionals"
        description="Check professional details and private credentials before approving care delivery."
      />
      <div className="filter-row">
        {[
          "",
          "Needs review",
          "Pending",
          "Resubmission Required",
          "Verified",
          "Rejected",
          "Suspended",
        ].map((v) => (
          <Link
            key={v}
            aria-current={(query.status ?? "") === v}
            href={"/dashboard/providers" + (v ? "?status=" + v : "")}
          >
            {v || "All professionals"}
          </Link>
        ))}
      </div>
      <div className="grid-2">
        {providers.length ? (
          providers.map((p) => (
            <Panel key={p.id}>
              <div className="provider-head">
                <Avatar
                  name={p.public_name || "New provider"}
                  userId={p.id}
                  size="large"
                />
                <div>
                  <h2>{p.public_name || "New application"}</h2>
                  <p className="muted text-xs">
                    {p.profession} · {p.experience_years} years’ experience
                  </p>
                  <Badge status={p.verification} />
                </div>
              </div>
              <p className="text-sm mt-5">
                {p.qualifications || "Qualifications not submitted."}
              </p>
              <p className="muted text-xs mt-3">
                {p.specialisation} · {p.areas?.join(", ") || "No service areas"}
              </p>
              <p className="muted text-xs mt-3">{p.bio}</p>
              <div className="mt-5">
                <h3 className="text-sm mb-3">Verification checklist</h3>
                {(() => {
                  const s = checklistSummary(
                    p.profession,
                    documentsOf(p.id),
                    today,
                  );
                  return (
                    <p className="muted text-xs">
                      {s.accepted} of {s.required} required items accepted
                      {s.waiting ? ` · ${s.waiting} waiting for review` : ""}
                    </p>
                  );
                })()}
                <p className="muted text-xs">
                  Mobile:{" "}
                  {phoneOf.get(p.id) ? (
                    <a className="text-link" href={"tel:" + phoneOf.get(p.id)}>
                      {shownPhone(phoneOf.get(p.id)!)}
                    </a>
                  ) : (
                    "not given yet"
                  )}
                </p>
                {phoneOn && (
                  <p className="muted text-xs">
                    {phoneVerified.has(p.id)
                      ? "Mobile number verified"
                      : "Mobile number not verified yet (needed before approval)"}
                  </p>
                )}
                <Link
                  className="text-link mt-3"
                  href={"/dashboard/providers/" + p.id}
                >
                  Review documents and registration →
                </Link>
              </div>
              {p.verification !== "Rejected" && (
                <details className="mt-5">
                  <summary>Record a verification decision</summary>
                  <ActionForm
                    op="verify"
                    fields={{ p_provider: p.id }}
                    label="Save decision"
                  >
                    <label>
                      Decision
                      <select name="p_status">
                        {(p.verification === "Verified"
                          ? ["Suspended"]
                          : p.verification === "Pending"
                            ? ["Verified", "Resubmission Required", "Rejected"]
                            : p.verification === "Resubmission Required"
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
                      Approval needs a complete profile and service, every
                      checklist item accepted and current, and both registration
                      checks. Suspending a professional releases future
                      confirmed visits for reassignment.
                    </small>
                  </ActionForm>
                </details>
              )}
              <details className="mt-5">
                <summary>Verification history</summary>
                {h.data
                  ?.filter((x) => x.provider_id === p.id)
                  .map((x) => (
                    <div className="activity-item" key={x.id}>
                      <div>
                        <Badge status={x.status} />
                        <p>{x.reason}</p>
                        <small>{dateTime(x.created_at, tz)}</small>
                      </div>
                    </div>
                  ))}
              </details>
            </Panel>
          ))
        ) : (
          <Panel>
            <Empty
              kind="search"
              title="No applications in this view"
              description="Provider applications will appear here for review."
            />
          </Panel>
        )}
      </div>
    </>
  );
}
