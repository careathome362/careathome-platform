import { brand } from "@/lib/brand";
import Link from "next/link";
import { Download } from "lucide-react";
import { Panel, Badge } from "./care-ui";
import { PasswordField, SecurityForm } from "./security-form";
import { getI18n } from "@/i18n/server";
import { accountLinks, accountSessions } from "@/modules/accounts/security";
import { accountEmailMode } from "@/modules/accounts/email";
import { isPhoneOnlyEmail } from "@/lib/phone";
import {
  changeMobileNumber,
  saveMobileNumber,
} from "@/modules/accounts/phone-actions";
import { MobileField } from "./mobile-field";
import { shownPhone } from "@/lib/phone";
import {
  requestEmailChange,
  inviteAdministrator,
  revokeAccountLink,
  revokeAccountSessions,
  closeOwnAccount,
} from "@/modules/accounts/security-actions";

export async function AccountEmailPanel({ email }: { email: string }) {
  const links = await accountLinks("email");
  const { t, rich, dateTime } = await getI18n();
  return (
    <Panel title={t("acct.emailTitle")}>
      <p className="security-current">
        {isPhoneOnlyEmail(email)
          ? t("acct.noEmail")
          : rich("acct.currentEmail", {
              email: (
                <strong>
                  <bdi>{email}</bdi>
                </strong>
              ),
            })}
      </p>
      <DeliveryNotice />
      <SecurityForm
        action={requestEmailChange}
        label={t("acct.sendVerification")}
        otp="email"
      >
        <label>
          {t("acct.newEmail")}
          <input
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            required
          />
        </label>
        <PasswordField />
        <p className="hint">{t("acct.emailHint")}</p>
      </SecurityForm>
      <div className="security-list">
        {links
          .filter((link) => link.status === "Pending")
          .map((link) => (
            <div className="security-item" key={link.id}>
              <p>
                {rich("acct.awaiting", {
                  email: (
                    <strong>
                      <bdi>{link.email}</bdi>
                    </strong>
                  ),
                })}
              </p>
              <p className="hint">
                {t("acct.expires", {
                  time: dateTime(link.expires_at.toISOString()),
                })}
              </p>
              <details>
                <summary>{t("acct.cancelChange")}</summary>
                <SecurityForm
                  action={revokeAccountLink}
                  label={t("acct.cancelChangeButton")}
                  otp="revoke-link"
                >
                  <input type="hidden" name="id" value={link.id} />
                  <PasswordField />
                </SecurityForm>
              </details>
            </div>
          ))}
      </div>
    </Panel>
  );
}
/** Settings: add or change the mobile number (SMS code to the new number). */
export async function MobileNumberPanel({
  status,
  professional,
}: {
  status: {
    has_phone: boolean;
    verified: boolean;
    masked: string | null;
  } | null;
  professional: boolean;
}) {
  const { t, rich } = await getI18n();
  return (
    <Panel id="mobile-number" title={t("acct.mobileTitle")}>
      <p className="security-current">
        {status?.has_phone && status.masked
          ? rich(
              status.verified ? "acct.mobileCurrent" : "acct.mobilePending",
              {
                phone: (
                  <strong>
                    <bdi>{status.masked}</bdi>
                  </strong>
                ),
              },
            )
          : t("acct.mobileNone")}{" "}
        {status?.verified && <Badge status="Verified" />}
      </p>
      {professional && !status?.verified && (
        <p className="notice">{t("acct.mobileNeededPro")}</p>
      )}
      <SecurityForm
        action={saveMobileNumber}
        label={t("acct.mobileSave")}
        otp="phone"
      >
        <label>
          {t("acct.mobileNew")}
          <input
            name="p_phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="0300 1234567"
            maxLength={16}
            pattern="^(\+?92|0)?\s?3\d{2}[\s-]?\d{7}$"
            required
          />
        </label>
        <PasswordField />
        <p className="hint">{t("acct.mobileHint")}</p>
      </SecurityForm>
    </Panel>
  );
}
/** Settings: the active mobile number, changed with the password and an email code (migration 061). */
export async function ActiveMobilePanel({ phone }: { phone: string | null }) {
  const { t, rich } = await getI18n();
  return (
    <Panel id="mobile-number" title={t("mobile.settingsTitle")}>
      <p className="security-current">
        {phone
          ? rich("mobile.current", {
              phone: (
                <strong>
                  <bdi>{shownPhone(phone)}</bdi>
                </strong>
              ),
            })
          : t("mobile.none")}
      </p>
      <SecurityForm
        action={changeMobileNumber}
        label={t("mobile.change")}
        otp="mobile"
      >
        <MobileField
          name="p_phone"
          consent={false}
          label={t("mobile.new")}
          hint={t("mobile.changeHint")}
        />
        <PasswordField />
      </SecurityForm>
    </Panel>
  );
}
export async function DeliveryNotice() {
  const { t } = await getI18n();
  return accountEmailMode() === "development" ? (
    <p className="notice">{t("sec.deliveryNotice")}</p>
  ) : null;
}
/** Right of access: a plain form, so the browser saves the file the route returns. */
export async function DataExportPanel() {
  const { t } = await getI18n();
  return (
    <Panel title={t("acct.dataTitle")}>
      <p className="hint">{t("acct.dataHint")}</p>
      <form method="post" action="/api/account/export">
        <button className="secondary-link">
          <Download size={16} aria-hidden /> {t("acct.dataButton")}
        </button>
      </form>
    </Panel>
  );
}
export async function CloseAccountPanel() {
  const { t } = await getI18n();
  return (
    <Panel title={t("acct.closeTitle")}>
      <p className="hint">{t("acct.closeHint")}</p>
      <details className="security-item">
        <summary>{t("acct.reviewClose")}</summary>
        <SecurityForm
          action={closeOwnAccount}
          label={t("acct.closeButton")}
          otp="close-account"
        >
          <PasswordField />
          <label className="check-label">
            <input name="confirm_close" type="checkbox" required />
            {t("acct.understand")}
          </label>
          <label className="check-label">
            <input name="request_erasure" type="checkbox" />
            {t("acct.erase")}
          </label>
        </SecurityForm>
      </details>
    </Panel>
  );
}
export async function AdministratorInvitations() {
  const { dateTime } = await getI18n();
  const links = await accountLinks("admin");
  return (
    <Panel title="Invite an administrator">
      <p className="security-current">
        Use a new, dedicated email address. Invitations expire after 24 hours
        and can be revoked before acceptance. {brand.name} allows at most three
        active administrators, and pending invitations count toward that limit.
      </p>
      <p className="hint">
        Confirm your password and verify two-step security in{" "}
        <Link href="/dashboard/settings" className="text-link">
          Settings & security
        </Link>{" "}
        before inviting someone.
      </p>
      <DeliveryNotice />
      <SecurityForm
        action={inviteAdministrator}
        label="Send administrator invitation"
        otp="admin"
      >
        <label>
          Administrator email
          <input
            type="email"
            name="email"
            autoComplete="off"
            maxLength={254}
            required
          />
        </label>
        <PasswordField />
      </SecurityForm>
      <div className="security-list">
        {links.length === 0 && (
          <p className="muted">No administrator invitations yet.</p>
        )}
        {links.map((link) => (
          <article className="security-item" key={link.id}>
            <div className="security-row">
              <strong>{link.email}</strong>
              <Badge status={link.status} />
            </div>
            <p className="hint">
              Expires {dateTime(link.expires_at.toISOString())}
            </p>
            {link.status === "Pending" && (
              <details>
                <summary>Revoke invitation</summary>
                <SecurityForm
                  action={revokeAccountLink}
                  label="Revoke invitation"
                  otp="revoke-link"
                >
                  <input type="hidden" name="id" value={link.id} />
                  <PasswordField />
                </SecurityForm>
              </details>
            )}
          </article>
        ))}
      </div>
    </Panel>
  );
}
function browserLabel(agent: string) {
  const browser = /Edg\//.test(agent)
    ? "Edge"
    : /Firefox\//.test(agent)
      ? "Firefox"
      : /Chrome\//.test(agent)
        ? "Chrome"
        : /Safari\//.test(agent)
          ? "Safari"
          : "Browser";
  const device = /iPhone|iPad/.test(agent)
    ? "Apple mobile"
    : /Android/.test(agent)
      ? "Android"
      : /Windows/.test(agent)
        ? "Windows"
        : /Macintosh/.test(agent)
          ? "Mac"
          : "Other device";
  return `${browser} · ${device}`;
}
export async function AccountSessionsPanel() {
  const sessions = await accountSessions();
  const { t, dateTime } = await getI18n();
  return (
    <Panel title={t("acct.sessionsTitle")}>
      <p className="hint">{t("acct.sessionsHint")}</p>
      <div className="security-list">
        {sessions.map((session) => (
          <article className="security-item" key={session.id}>
            <div className="security-row">
              <strong>{browserLabel(session.agent)}</strong>
              {session.is_current && <Badge status="This session" />}
            </div>
            <p className="hint">
              {t("acct.renewed", {
                time: dateTime(session.updated_at.toISOString()),
              })}
            </p>
            {!session.is_current && (
              <details>
                <summary>{t("acct.signOutThis")}</summary>
                <SecurityForm
                  action={revokeAccountSessions}
                  label={t("acct.signOutSelected")}
                  otp="sessions"
                >
                  <input type="hidden" name="id" value={session.id} />
                  <PasswordField />
                </SecurityForm>
              </details>
            )}
          </article>
        ))}
      </div>
      {sessions.some((session) => !session.is_current) && (
        <details>
          <summary>{t("acct.signOutAll")}</summary>
          <SecurityForm
            action={revokeAccountSessions}
            label={t("acct.signOutOthers")}
            otp="sessions"
          >
            <PasswordField />
          </SecurityForm>
        </details>
      )}
    </Panel>
  );
}
