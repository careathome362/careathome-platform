import { getI18n } from "@/i18n/server";
import Link from "next/link";
import { PageHeading, Panel, ActionForm } from "@/components/care-ui";
import {
  BellRing,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
} from "lucide-react";
import { MfaPanel, MfaMaintenance } from "@/components/mfa-panel";
import { AppearancePreferences } from "@/components/appearance";
import {
  AccountEmailPanel,
  AccountSessionsPanel,
  CloseAccountPanel,
  DataExportPanel,
  MobileNumberPanel,
  ActiveMobilePanel,
} from "@/components/account-security";
import type { SectionProps } from "./types";
import { authenticationPool } from "@/lib/database/auth-server";
import { phoneSignInOn } from "@/modules/sms/send";
import { SignInSecurity } from "@/components/sign-in-security";
import { PushToggle } from "@/components/push-toggle";

export async function SettingsSection({ account }: SectionProps) {
  const { client, profile } = account;
  const { t } = await getI18n();
  const { data: config } = await client.from("settings").select("*").single();
  const tz = config?.timezone ?? "Asia/Karachi";
  const phoneOn =
    profile.role !== "admin" &&
    (await phoneSignInOn(authenticationPool()).catch(() => false));
  const { data: phone } = phoneOn
    ? await client.rpc("my_phone_status", {})
    : { data: null };
  const activeMobile =
    profile.role === "admin"
      ? null
      : ((
          await authenticationPool().query<{ phoneNumber: string | null }>(
            'select "phoneNumber" from public.identity_users where id=$1',
            [profile.id],
          )
        ).rows[0]?.phoneNumber ?? null);
  return (
    <>
      <PageHeading
        title={t("settings.title")}
        description={t("settings.intro")}
      />
      <nav className="settings-jump" aria-label={t("settings.jump")}>
        <a href="#settings-security">{t("settings.groupSecurity")}</a>
        <a href="#settings-alerts">{t("settings.groupAlerts")}</a>
        <a href="#settings-account">{t("settings.groupAccount")}</a>
        <a href="#settings-care">{t("settings.groupCare")}</a>
      </nav>
      <section
        id="settings-security"
        className="settings-group"
        aria-labelledby="settings-security-title"
      >
        <h2 id="settings-security-title" className="settings-group-title">
          <ShieldCheck size={18} /> {t("settings.groupSecurity")}
        </h2>
        <div className="mb-6">
          <SignInSecurity role={profile.role} />
        </div>
        <div className="grid-2">
          <Panel title={t("settings.twoStep")}>
            <MfaPanel enabled={account.user.twoFactorEnabled === true} />
            {account.user.twoFactorEnabled && <MfaMaintenance />}
            <p className="security-note">{t("settings.twoStepText")}</p>
            <Link className="text-link" href="/auth/password">
              {t("settings.changePassword")}
            </Link>
          </Panel>
          <AccountSessionsPanel />
        </div>
      </section>
      <section
        id="settings-alerts"
        className="settings-group"
        aria-labelledby="settings-alerts-title"
      >
        <h2 id="settings-alerts-title" className="settings-group-title">
          <BellRing size={18} /> {t("settings.groupAlerts")}
        </h2>
        <div className="grid-2">
          <Panel title={t("push.title")}>
            <PushToggle
              publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null}
            />
          </Panel>
          <Panel title={t("settings.appearance")}>
            <AppearancePreferences />
          </Panel>
        </div>
      </section>
      <section
        id="settings-account"
        className="settings-group"
        aria-labelledby="settings-account-title"
      >
        <h2 id="settings-account-title" className="settings-group-title">
          <UserRound size={18} /> {t("settings.groupAccount")}
        </h2>
        <div className="grid-2">
          <AccountEmailPanel email={account.user.email} />
          {!phoneOn && profile.role !== "admin" && (
            <ActiveMobilePanel phone={activeMobile} />
          )}
          {phoneOn && (
            <MobileNumberPanel
              status={
                ((Array.isArray(phone) ? phone[0] : phone) ?? null) as {
                  has_phone: boolean;
                  verified: boolean;
                  masked: string | null;
                } | null
              }
              professional={profile.role === "provider"}
            />
          )}
          <DataExportPanel />
          {profile.role !== "admin" && <CloseAccountPanel />}
        </div>
      </section>
      <section
        id="settings-care"
        className="settings-group"
        aria-labelledby="settings-care-title"
      >
        <h2 id="settings-care-title" className="settings-group-title">
          <SlidersHorizontal size={18} /> {t("settings.groupCare")}
        </h2>
        <div className="grid-2">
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
                  than the lead time before the visit. Patients book at least
                  the lead time plus one hour ahead.
                </small>
                <small>
                  Commission is set on the{" "}
                  <Link
                    className="text-link"
                    href="/dashboard/payouts#commission"
                  >
                    Payouts
                  </Link>{" "}
                  page, where changes are scheduled with notice to
                  professionals.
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
          ) : null}
          {profile.role === "admin" ? (
            <Panel id="request-policy" title="Open requests and cancellations">
              <ActionForm op="request-policy" label="Save policy">
                {(
                  [
                    [
                      "p_open_request_minutes",
                      "Request stays open, minutes",
                      10,
                      240,
                      config?.open_request_minutes ?? 60,
                    ],
                    [
                      "p_min_notice_minutes",
                      "Minimum notice, minutes",
                      30,
                      2880,
                      config?.min_notice_minutes ?? 120,
                    ],
                    [
                      "p_open_request_lead_minutes",
                      "Close before the visit, minutes",
                      15,
                      720,
                      config?.open_request_lead_minutes ?? 60,
                    ],
                    [
                      "p_price_band_min_percent",
                      "Lowest price, % of standard",
                      10,
                      100,
                      config?.price_band_min_percent ?? 70,
                    ],
                    [
                      "p_price_band_max_percent",
                      "Highest price, % of standard",
                      100,
                      400,
                      config?.price_band_max_percent ?? 150,
                    ],
                    [
                      "p_patient_free_cancel_hours",
                      "Patients cancel free until, hours before",
                      0,
                      72,
                      config?.patient_free_cancel_hours ?? 6,
                    ],
                    [
                      "p_late_cancel_fee_percent",
                      "Late cancellation fee for the professional, %",
                      0,
                      100,
                      config?.late_cancel_fee_percent ?? 20,
                    ],
                    [
                      "p_provider_strike_hours",
                      "Professional cancellation is late under, hours",
                      0,
                      72,
                      config?.provider_strike_hours ?? 12,
                    ],
                    [
                      "p_strike_limit",
                      "Late cancellations before a pause",
                      1,
                      20,
                      config?.strike_limit ?? 3,
                    ],
                    [
                      "p_strike_window_days",
                      "Counted over, days",
                      1,
                      365,
                      config?.strike_window_days ?? 30,
                    ],
                    [
                      "p_pause_days",
                      "Pause length, days",
                      1,
                      90,
                      config?.pause_days ?? 7,
                    ],
                  ] as const
                ).map(([name, label, min, max, value]) => (
                  <label key={name}>
                    {label}
                    <input
                      name={name}
                      type="number"
                      min={min}
                      max={max}
                      defaultValue={value}
                      required
                    />
                  </label>
                ))}
                <small>
                  Saving needs your password and an emailed code for these exact
                  numbers. Changes apply to new requests and cancellations;
                  existing visits keep their price.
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
                  <dd>
                    {t("settings.hours", {
                      hours: config?.cancellation_cutoff_hours,
                    })}
                  </dd>
                </div>
                <div>
                  <dt>{t("settings.buffer")}</dt>
                  <dd>
                    {t("common.minutes", {
                      minutes: config?.travel_buffer_minutes,
                    })}
                  </dd>
                </div>
              </dl>
              <p className="security-note">{t("settings.contactWithin")}</p>
            </Panel>
          )}
        </div>
      </section>
    </>
  );
}
