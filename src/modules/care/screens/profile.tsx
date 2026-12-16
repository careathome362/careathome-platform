import Link from "next/link";
import {
  PageHeading,
  Panel,
  Badge,
  ActionForm,
  ConfirmAction,
  Avatar,
} from "@/components/care-ui";
import {
  saveProfilePhoto,
  removeProfilePhoto,
} from "@/modules/accounts/photo-actions";
import { HomeLocation } from "@/components/home-location";
import { VerificationChecklist } from "@/components/verification-checklist";
import { councilFor, dateLabel } from "@/modules/verification/checklist";
import type { VerificationItem } from "@/modules/care/types";
import { distanceLabel } from "@/modules/safety/location";
import type { EmergencyContact } from "@/modules/care/types";
import { SubmitButton } from "@/components/submit-button";
import { CredentialUpload } from "@/components/credential-upload";
import { updateProfile } from "@/modules/bookings/actions";
import { getI18n } from "@/i18n/server";
import { professionalText } from "@/i18n/labels";
import { verificationNextStep } from "@/modules/care/verification";
import type { SectionProps } from "./types";

export async function ProfileSection({ account }: SectionProps) {
  const { client, profile } = account;
  const { data: config } = await client.from("settings").select("*").single();
  const tz = config?.timezone ?? "Asia/Karachi";
  const { t, text, dateTime } = await getI18n();

  if (profile.role === "patient") {
    const [{ data }, contactRows] = await Promise.all([
      client.from("patient_profiles").select("*").eq("id", profile.id).single(),
      client.rpc("my_emergency_contacts", {}),
    ]);
    const contacts = (
      Array.isArray(contactRows.data) ? contactRows.data : []
    ) as EmergencyContact[];
    const homeSaved =
      data?.home_lat != null && data?.home_located_at
        ? t("profile.homeSaved", { time: dateTime(data.home_located_at, tz) }) +
          (data.home_accuracy_m != null
            ? t("profile.homeAccuracy", {
                distance: distanceLabel(Number(data.home_accuracy_m)),
              })
            : "")
        : null;
    return (
      <>
        <PageHeading
          title={t("profile.patientTitle")}
          description={t("profile.patientIntro")}
        />
        <div className="detail-grid">
          <Panel title={t("profile.personal")}>
            <form action={updateProfile}>
              <label>
                {t("auth.fullName")}
                <input
                  name="name"
                  defaultValue={profile.name}
                  minLength={2}
                  maxLength={100}
                  required
                />
              </label>
              <label>
                {t("profile.usualArea")}
                <input name="area" defaultValue={data?.area} maxLength={100} />
              </label>
              <label>
                {t("profile.usualAddress")}
                <textarea
                  name="address"
                  defaultValue={data?.address}
                  maxLength={500}
                />
              </label>
              <SubmitButton>{t("profile.save")}</SubmitButton>
            </form>
          </Panel>
          <Panel title={t("profile.homeTitle")}>
            <HomeLocation saved={homeSaved} />
          </Panel>
          <Panel title={t("profile.contactsTitle")}>
            <p className="muted text-xs mb-4">{t("profile.contactsText")}</p>
            <div className="stack">
              {[1, 2].map((slot) => {
                const c = contacts.find((x) => x.slot === slot);
                return (
                  <div key={slot} className="security-item">
                    <h3 className="text-sm font-semibold mb-2">
                      {t("profile.contactN", { n: slot })}
                    </h3>
                    <ActionForm
                      op="emergency_contact"
                      fields={{ p_position: slot }}
                      back="/dashboard/profile"
                      label={
                        c ? t("profile.saveContact") : t("profile.addContact")
                      }
                    >
                      <div className="form-row">
                        <label>
                          {t("profile.name")}
                          <input
                            name="p_name"
                            defaultValue={c?.name}
                            minLength={2}
                            maxLength={100}
                            required
                          />
                        </label>
                        <label>
                          {t("profile.relationship")}
                          <input
                            name="p_relationship"
                            defaultValue={c?.relationship}
                            maxLength={50}
                            placeholder={t("profile.relationshipExample")}
                          />
                        </label>
                      </div>
                      <label>
                        {t("profile.phone")}
                        <input
                          name="p_phone"
                          type="tel"
                          defaultValue={c?.phone}
                          minLength={7}
                          maxLength={25}
                          required
                        />
                      </label>
                    </ActionForm>
                    {c && (
                      <ConfirmAction
                        summary={t("profile.removeContact")}
                        warning={t("profile.removeWarning")}
                        op="emergency_contact"
                        fields={{
                          p_position: slot,
                          p_name: "",
                          p_relationship: "",
                          p_phone: "",
                          p_delete: "true",
                        }}
                        back="/dashboard/profile"
                        label={t("profile.removeButton")}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </Panel>
          <Panel title={t("profile.private")}>
            <p className="muted text-sm">{t("profile.privateText")}</p>
            <Link className="text-link mt-5" href="/dashboard/settings">
              {t("profile.security")}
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
  const photoCheck = await client.rpc("has_profile_photo", {});
  const hasPhoto = (photoCheck.data as unknown) === true;
  const provider = p.data;
  const items = (
    Array.isArray(checklist.data) ? checklist.data : []
  ) as VerificationItem[];
  const reg = (
    Array.isArray(registration.data) ? registration.data[0] : null
  ) as {
    cnic_masked: string;
    council: string;
    registration_number: string;
    number_checked: boolean;
    cnic_checked: boolean;
  } | null;
  const council = councilFor(provider?.profession ?? "nurse");
  return (
    <>
      <PageHeading
        title={t("profile.proTitle")}
        description={t("profile.proIntro")}
      />
      <Panel
        id="photo"
        title={t("photo.title")}
        description={t("photo.intro")}
        className="photo-panel mb-6"
      >
        <div className="photo-row">
          <Avatar
            name={provider?.public_name || profile.name}
            userId={hasPhoto ? profile.id : null}
            size="large"
          />
          <form action={saveProfilePhoto} className="photo-form">
            <label className="field">
              <span>{hasPhoto ? t("photo.replace") : t("photo.choose")}</span>
              <input
                type="file"
                name="photo"
                accept="image/jpeg,image/png,image/webp"
                required
              />
            </label>
            <small className="muted">{t("photo.rules")}</small>
            <SubmitButton>{t("photo.save")}</SubmitButton>
          </form>
          {hasPhoto && (
            <form action={removeProfilePhoto}>
              <SubmitButton variant="ghost">{t("photo.remove")}</SubmitButton>
            </form>
          )}
        </div>
      </Panel>
      <div className="detail-grid">
        <Panel title={t("profile.proProfile")}>
          <div className="mb-5">
            <Badge status={provider?.verification ?? "Pending"} />
            <p className="notice">
              {text(verificationNextStep(provider?.verification ?? "Pending"))}
            </p>
            {["Resubmission Required", "Rejected"].includes(
              provider?.verification ?? "",
            ) &&
              h.data?.[0]?.reason && (
                <p className="notice">
                  <strong>{t("profile.careNote")}</strong> {h.data[0].reason}
                </p>
              )}
            <p className="security-note">{t("profile.verifiedChange")}</p>
          </div>
          <ActionForm op="provider" label={t("profile.submit")}>
            <label>
              {t("profile.publicName")}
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
                {t("profile.experience")}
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
                {t("profile.contactNumber")}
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
              {t("profile.gender")}
              <select
                name="p_gender"
                defaultValue={provider?.gender ?? ""}
                aria-describedby="gender-hint"
                required
              >
                <option value="" disabled>
                  {t("profile.choose")}
                </option>
                <option value="Female">{t("profile.female")}</option>
                <option value="Male">{t("profile.male")}</option>
              </select>
            </label>
            <small id="gender-hint" className="muted">
              {t("profile.genderHint")}
            </small>
            <label>
              {t("profile.qualifications")}
              <textarea
                name="p_qualifications"
                defaultValue={provider?.qualifications}
                minLength={3}
                maxLength={2000}
                required
              />
            </label>
            <label>
              {t("profile.specialisation")}
              <input
                name="p_specialisation"
                defaultValue={provider?.specialisation}
                maxLength={200}
              />
            </label>
            <label>
              {t("profile.approach")}
              <textarea
                name="p_bio"
                defaultValue={provider?.bio}
                maxLength={2000}
                rows={4}
              />
            </label>
            <label>
              {t("profile.areas")}
              <input
                name="p_areas"
                defaultValue={provider?.areas?.join(", ")}
                maxLength={2000}
                required
              />
            </label>
            <fieldset>
              <legend className="text-xs mb-3 font-semibold">
                {t("profile.services", {
                  profession: professionalText(
                    t,
                    null,
                    provider?.profession ?? "nurse",
                  ),
                })}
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
          <Panel title={t("profile.registration")}>
            <p className="muted text-xs mb-4">
              {t("profile.registrationText", { council })}
            </p>
            {reg && (
              <dl className="detail-list mb-4">
                <div>
                  <dt>{t("profile.cnic")}</dt>
                  <dd>
                    {reg.cnic_masked}
                    <small className="block">
                      {reg.cnic_checked
                        ? t("profile.cnicChecked")
                        : t("profile.waitingCheck")}
                    </small>
                  </dd>
                </div>
                <div>
                  <dt>
                    {t("profile.councilNumber", { council: reg.council })}
                  </dt>
                  <dd>
                    {reg.registration_number}
                    <small className="block">
                      {reg.number_checked
                        ? t("profile.numberChecked")
                        : t("profile.waitingCheck")}
                    </small>
                  </dd>
                </div>
              </dl>
            )}
            <ActionForm
              op="registration"
              back="/dashboard/profile"
              label={
                reg
                  ? t("profile.updateRegistration")
                  : t("profile.saveRegistration")
              }
            >
              <label>
                {t("profile.cnicNumber")}
                <input
                  name="p_cnic"
                  inputMode="numeric"
                  placeholder="12345-1234567-1"
                  maxLength={15}
                  required
                />
              </label>
              <label>
                {t("profile.registrationNumber", { council })}
                <input
                  name="p_number"
                  defaultValue={reg?.registration_number}
                  minLength={3}
                  maxLength={40}
                  required
                />
              </label>
              {reg && <small className="muted">{t("profile.recheck")}</small>}
            </ActionForm>
          </Panel>
          <Panel title={t("profile.checklist")}>
            <p className="muted text-xs mb-4">{t("profile.checklistText")}</p>
            <VerificationChecklist
              items={items}
              profession={provider?.profession ?? "nurse"}
              mode="provider"
              back="/dashboard/profile"
            />
          </Panel>
          <Panel title={t("profile.otherDocs")}>
            <p className="muted text-xs mb-5">{t("profile.otherDocsText")}</p>
            <CredentialUpload
              profession={provider?.profession ?? "nurse"}
              initialKind="other"
            />
            {c.data
              ?.filter((d) => d.kind === "other")
              .map((d) => (
                <div className="activity-item" key={d.id}>
                  <div>
                    <strong>{d.label}</strong>
                    <p>
                      {dateLabel(d.expires_on)
                        ? t("profile.expires", {
                            date: dateLabel(d.expires_on),
                          })
                        : t("profile.noExpiry")}{" "}
                      ·{" "}
                      {d.review_status === "Accepted"
                        ? t("profile.reviewed")
                        : t("profile.awaitingReview")}
                    </p>
                    <a className="text-link" href={"/api/credentials/" + d.id}>
                      {t("profile.openDocument")}
                    </a>
                  </div>
                </div>
              ))}
          </Panel>
          <Panel title={t("profile.history")}>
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
