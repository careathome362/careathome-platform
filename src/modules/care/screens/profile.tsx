import Link from "next/link";
import { PageHeading, Panel, Badge, ActionForm, ConfirmAction } from "@/components/care-ui";
import { HomeLocation } from "@/components/home-location";
import { VerificationChecklist } from "@/components/verification-checklist";
import { councilFor, dateLabel } from "@/modules/verification/checklist";
import type { VerificationItem } from "@/modules/care/types";
import { distanceLabel } from "@/modules/safety/location";
import type { EmergencyContact } from "@/modules/care/types";
import { SubmitButton } from "@/components/submit-button";
import { CredentialUpload } from "@/components/credential-upload";
import { updateProfile } from "@/modules/bookings/actions";
import { dateTime } from "@/lib/format";
import { verificationNextStep } from "@/modules/care/verification";
import type { SectionProps } from "./types";

export async function ProfileSection({ account }: SectionProps) {
  const { client, profile } = account;
  const { data: config } = await client.from("settings").select("*").single();
  const tz = config?.timezone ?? "Asia/Karachi";

  if (profile.role === "patient") {
    const [{ data }, contactRows] = await Promise.all([
      client.from("patient_profiles").select("*").eq("id", profile.id).single(),
      client.rpc("my_emergency_contacts", {}),
    ]);
    const contacts = (Array.isArray(contactRows.data) ? contactRows.data : []) as EmergencyContact[];
    const homeSaved =
      data?.home_lat != null && data?.home_located_at
        ? `Saved ${dateTime(data.home_located_at, tz)}` +
          (data.home_accuracy_m != null
            ? ` · accurate to about ${distanceLabel(Number(data.home_accuracy_m))}`
            : "")
        : null;
    return (
      <>
        <PageHeading
          title="Care starts with knowing you."
          description="Keep your name and usual visit location up to date."
        />
        <div className="detail-grid">
          <Panel title="Your personal details">
            <form action={updateProfile}>
              <label>
                Full name
                <input
                  name="name"
                  defaultValue={profile.name}
                  minLength={2}
                  maxLength={100}
                  required
                />
              </label>
              <label>
                Usual service area
                <input name="area" defaultValue={data?.area} maxLength={100} />
              </label>
              <label>
                Usual address
                <textarea
                  name="address"
                  defaultValue={data?.address}
                  maxLength={500}
                />
              </label>
              <SubmitButton>Save profile</SubmitButton>
            </form>
          </Panel>
          <Panel title="Home location">
            <HomeLocation saved={homeSaved} />
          </Panel>
          <Panel title="Emergency contacts">
            <p className="muted text-xs mb-4">
              Up to two people we can reach in an emergency. Your professional
              sees them only if they send an SOS during your visit.
            </p>
            <div className="stack">
              {[1, 2].map((slot) => {
                const c = contacts.find((x) => x.slot === slot);
                return (
                  <div key={slot} className="security-item">
                    <h3 className="text-sm font-semibold mb-2">Contact {slot}</h3>
                    <ActionForm
                      op="emergency_contact"
                      fields={{ p_position: slot }}
                      back="/dashboard/profile"
                      label={c ? "Save contact" : "Add contact"}
                    >
                      <div className="form-row">
                        <label>
                          Name
                          <input name="p_name" defaultValue={c?.name} minLength={2} maxLength={100} required />
                        </label>
                        <label>
                          Relationship
                          <input name="p_relationship" defaultValue={c?.relationship} maxLength={50} placeholder="e.g. Son" />
                        </label>
                      </div>
                      <label>
                        Phone
                        <input name="p_phone" type="tel" defaultValue={c?.phone} minLength={7} maxLength={25} required />
                      </label>
                    </ActionForm>
                    {c && (
                      <ConfirmAction
                        summary="Remove this contact"
                        warning="They will no longer be shown to the care team in an emergency."
                        op="emergency_contact"
                        fields={{ p_position: slot, p_name: "", p_relationship: "", p_phone: "", p_delete: "true" }}
                        back="/dashboard/profile"
                        label="Remove contact"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </Panel>
          <Panel title="Your space stays yours">
            <p className="muted text-sm">
              Your address and care information are private. Your assigned
              professional sees the information needed for your visit.
            </p>
            <Link className="text-link mt-5" href="/dashboard/settings">
              Manage account security →
            </Link>
          </Panel>
        </div>
      </>
    );
  }
  const [p, c, s, ps, contact, h, checklist, registration] = await Promise.all([
    client.from("provider_profiles").select("*").eq("id", profile.id).single(),
    client.from("credentials").select("*").eq("provider_id", profile.id),
    client.from("services").select("*").eq("active", true),
    client
      .from("provider_services")
      .select("service_id")
      .eq("provider_id", profile.id),
    client
      .from("provider_contacts")
      .select("phone")
      .eq("provider_id", profile.id)
      .single(),
    client
      .from("verification_history")
      .select("*")
      .eq("provider_id", profile.id)
      .order("created_at", { ascending: false }),
    client.rpc("verification_checklist", { p_provider: profile.id }),
    client.rpc("my_registration", {}),
  ]);
  const provider = p.data;
  const items = (Array.isArray(checklist.data) ? checklist.data : []) as VerificationItem[];
  const reg = (Array.isArray(registration.data) ? registration.data[0] : null) as
    | { cnic_masked: string; council: string; registration_number: string; number_checked: boolean; cnic_checked: boolean }
    | null;
  const council = councilFor(provider?.profession ?? "nurse");
  return (
    <>
      <PageHeading
        title="Let your expertise speak."
        description="Your profile, credentials, and service areas help us coordinate suitable visits."
      />
      <div className="detail-grid">
        <Panel title="Professional profile">
          <div className="mb-5">
            <Badge status={provider?.verification ?? "Pending"} />
            <p className="notice">
              {verificationNextStep(provider?.verification ?? "Pending")}
            </p>
            {["Resubmission Required", "Rejected"].includes(
              provider?.verification ?? "",
            ) &&
              h.data?.[0]?.reason && (
                <p className="notice">
                  <strong>Note from the care team:</strong> {h.data[0].reason}
                </p>
              )}
            <p className="security-note">
              Changes to a verified profile require a new review and move future
              confirmed visits to reassignment.
            </p>
          </div>
          <ActionForm op="provider" label="Save and submit for review">
            <label>
              Public name
              <input
                name="p_name"
                defaultValue={provider?.public_name || profile.name}
                minLength={2}
                maxLength={100}
                required
              />
            </label>
            <div className="form-row">
              <label>
                Years of experience
                <input
                  name="p_experience"
                  type="number"
                  min={0}
                  max={70}
                  defaultValue={provider?.experience_years ?? 0}
                  required
                />
              </label>
              <label>
                Private contact number
                <input
                  name="p_phone"
                  defaultValue={contact.data?.phone ?? ""}
                  type="tel"
                  minLength={7}
                  maxLength={25}
                  required
                />
              </label>
            </div>
            <label>
              Gender
              <select
                name="p_gender"
                defaultValue={provider?.gender ?? ""}
                aria-describedby="gender-hint"
                required
              >
                <option value="" disabled>
                  Choose…
                </option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
              </select>
            </label>
            <small id="gender-hint" className="muted">
              Many families ask for a female or male professional, so we only
              match you to visits that fit.
            </small>
            <label>
              Qualifications
              <textarea
                name="p_qualifications"
                defaultValue={provider?.qualifications}
                minLength={3}
                maxLength={2000}
                required
              />
            </label>
            <label>
              Specialisation
              <input
                name="p_specialisation"
                defaultValue={provider?.specialisation}
                maxLength={200}
              />
            </label>
            <label>
              About your approach
              <textarea
                name="p_bio"
                defaultValue={provider?.bio}
                maxLength={2000}
                rows={4}
              />
            </label>
            <label>
              Service areas, separated by commas
              <input
                name="p_areas"
                defaultValue={provider?.areas?.join(", ")}
                maxLength={2000}
                required
              />
            </label>
            <fieldset>
              <legend className="text-xs mb-3 font-semibold">
                Services you offer · {provider?.profession}
              </legend>
              <div className="stack">
                {s.data
                  ?.filter((x) => x.category === provider?.profession)
                  .map((x) => (
                    <label className="check-label" key={x.id}>
                      <input
                        type="checkbox"
                        name="p_services"
                        value={x.id}
                        defaultChecked={ps.data?.some(
                          (v) => v.service_id === x.id,
                        )}
                      />
                      {x.name}
                    </label>
                  ))}
              </div>
            </fieldset>
          </ActionForm>
        </Panel>
        <div className="stack">
          <Panel title="Registration details">
            <p className="muted text-xs mb-4">
              Visible only to you and the care team. We check your {council}{" "}
              number on the council&apos;s register.
            </p>
            {reg && (
              <dl className="detail-list mb-4">
                <div>
                  <dt>CNIC</dt>
                  <dd>
                    {reg.cnic_masked}
                    <small className="block">{reg.cnic_checked ? "Checked by the care team" : "Waiting for the care team to check"}</small>
                  </dd>
                </div>
                <div>
                  <dt>{reg.council} number</dt>
                  <dd>
                    {reg.registration_number}
                    <small className="block">{reg.number_checked ? "Checked on the register" : "Waiting for the care team to check"}</small>
                  </dd>
                </div>
              </dl>
            )}
            <ActionForm op="registration" back="/dashboard/profile" label={reg ? "Update registration details" : "Save registration details"}>
              <label>
                CNIC number
                <input name="p_cnic" inputMode="numeric" placeholder="12345-1234567-1" maxLength={15} required />
              </label>
              <label>
                {council} registration number
                <input name="p_number" defaultValue={reg?.registration_number} minLength={3} maxLength={40} required />
              </label>
              {reg && <small className="muted">Changing a checked number asks the care team to check it again.</small>}
            </ActionForm>
          </Panel>
          <Panel title="Verification checklist">
            <p className="muted text-xs mb-4">
              Each item is reviewed on its own. Upload a new copy before an item
              expires; your current copy keeps counting until then.
            </p>
            <VerificationChecklist
              items={items}
              profession={provider?.profession ?? "nurse"}
              mode="provider"
              back="/dashboard/profile"
            />
          </Panel>
          <Panel title="Other documents">
            <p className="muted text-xs mb-5">
              Optional supporting documents. Private documents are visible only
              to you and authorised administrators.
            </p>
            <CredentialUpload profession={provider?.profession ?? "nurse"} initialKind="other" />
            {c.data?.filter((d) => d.kind === "other").map((d) => (
              <div className="activity-item" key={d.id}>
                <div>
                  <strong>{d.label}</strong>
                  <p>
                    {dateLabel(d.expires_on) ? "Expires " + dateLabel(d.expires_on) : "No expiry"} ·{" "}
                    {d.review_status === "Accepted" ? "Reviewed" : "Awaiting review"}
                  </p>
                  <a className="text-link" href={"/api/credentials/" + d.id}>
                    Open private document →
                  </a>
                </div>
              </div>
            ))}
          </Panel>
          <Panel title="Verification history">
            {h.data?.map((x) => (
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
