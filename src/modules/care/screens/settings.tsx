import { getI18n } from "@/i18n/server";
import Link from "next/link";
import { PageHeading, Panel, ActionForm } from "@/components/care-ui";
import { MfaPanel, MfaMaintenance } from "@/components/mfa-panel";
import { AppearancePreferences } from "@/components/appearance";
import {
  AccountEmailPanel,
  AccountSessionsPanel,
  CloseAccountPanel,
} from "@/components/account-security";
import type { SectionProps } from "./types";
import { SignInSecurity } from "@/components/sign-in-security";

export async function SettingsSection({ account }: SectionProps) {
  const { client, profile } = account;
  const { t } = await getI18n(profile.role);
  const { data: config } = await client.from("settings").select("*").single();
  const tz = config?.timezone ?? "Asia/Karachi";
  return (
    <>
      <PageHeading
        title={t("settings.title")}
        description={t("settings.intro")}
      />
      {profile.role !== "admin" && (
        <div className="mb-6">
          <SignInSecurity role={profile.role} />
        </div>
      )}
      <div className="grid-2">
        <AccountEmailPanel email={account.user.email} />
        <AccountSessionsPanel />
        {profile.role !== "admin" && <CloseAccountPanel />}
        <Panel title={t("settings.appearance")}>
          <AppearancePreferences />
        </Panel>
        <Panel title={t("settings.twoStep")}>
          <MfaPanel enabled={account.user.twoFactorEnabled === true} />
          {account.user.twoFactorEnabled && <MfaMaintenance />}
          <p className="security-note">
            {t("settings.twoStepText")}
          </p>
          <Link className="text-link" href="/auth/password">
            {t("settings.changePassword")}
          </Link>
        </Panel>
        {profile.role === "admin" ? (
          <Panel title="Care coordination settings">
            <ActionForm op="settings" label="Save settings">
              <label>
                Display timezone
                <select name="p_timezone" defaultValue={config?.timezone}>
                  {["Asia/Karachi", "UTC", "Asia/Dubai"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Default currency
                <input
                  name="p_currency"
                  defaultValue={config?.currency}
                  pattern="[A-Z]{3}"
                  maxLength={3}
                  required
                />
              </label>
              <div className="form-row">
                <label>
                  Travel buffer, minutes
                  <input
                    name="p_buffer"
                    type="number"
                    min={0}
                    max={180}
                    defaultValue={config?.travel_buffer_minutes}
                    required
                  />
                </label>
                <label>
                  Cancellation cutoff, hours
                  <input
                    name="p_cutoff"
                    type="number"
                    min={0}
                    max={168}
                    defaultValue={config?.cancellation_cutoff_hours}
                    required
                  />
                </label>
              </div>
              <div className="form-row">
                <label>
                  Response window, hours
                  <input
                    name="p_window"
                    type="number"
                    min={1}
                    max={72}
                    defaultValue={config?.decision_window_hours ?? 24}
                    required
                  />
                </label>
                <label>
                  Response lead time, hours
                  <input
                    name="p_lead"
                    type="number"
                    min={1}
                    max={48}
                    defaultValue={config?.decision_lead_hours ?? 12}
                    required
                  />
                </label>
              </div>
              <small>
                Professionals answer within the response window, and no later
                than the lead time before the visit. Patients book at least the
                lead time plus one hour ahead.
              </small>
              <label>
                Commission, % of each new visit
                <input
                  name="p_commission"
                  type="number"
                  min={0}
                  max={50}
                  step={0.01}
                  defaultValue={Number(config?.commission_percent ?? 0)}
                  required
                />
              </label>
              <small>
                0% during the launch period: professionals receive the full
                visit price. A change applies only to visits booked afterwards.
              </small>
              <label className="check-label">
                <input
                  name="p_expiry"
                  type="checkbox"
                  defaultChecked={config?.enforce_credential_expiry}
                />
                Require current credentials for assignment
              </label>
              <label className="check-label">
                <input
                  name="p_mfa"
                  type="checkbox"
                  defaultChecked={config?.require_admin_mfa}
                />
                Require administrator two-step verification
              </label>
              <small>
                Verify your authenticator first before enforcing administrator
                MFA. Existing booking prices remain unchanged.
              </small>
            </ActionForm>
          </Panel>
        ) : (
          <Panel title={t("settings.current")}>
            <dl className="detail-list">
              <div>
                <dt>Timezone</dt>
                <dd>{tz}</dd>
              </div>
              <div>
                <dt>{t("settings.cancelNotice")}</dt>
                <dd>{t("settings.hours", { hours: config?.cancellation_cutoff_hours })}</dd>
              </div>
              <div>
                <dt>{t("settings.buffer")}</dt>
                <dd>{t("common.minutes", { minutes: config?.travel_buffer_minutes })}</dd>
              </div>
            </dl>
            <p className="security-note">
              {t("settings.contactWithin")}
            </p>
          </Panel>
        )}
      </div>
    </>
  );
}
