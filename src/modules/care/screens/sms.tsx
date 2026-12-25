import { MessageSquareText, Radio, ShieldCheck } from "lucide-react";
import { PageHeading, Panel, Badge } from "@/components/care-ui";
import { PasswordField, SecurityForm } from "@/components/security-form";
import { authenticationPool } from "@/lib/database/auth-server";
import { getI18n } from "@/i18n/server";
import { envSender } from "@/modules/sms/send";
import { openSecret } from "@/modules/sms/secret-box";
import { textbeeLastSeen } from "@/modules/sms/textbee";
import {
  saveSmsLimit,
  saveSmsSender,
  setSmsSenderRole,
  switchSms,
  switchPhoneSignIn,
  testSmsSender,
} from "@/modules/sms/admin-actions";
import type { SectionProps } from "./types";
import { TrendTile } from "@/components/trend";

type Sender = {
  id: string;
  label: string;
  device_id: string | null;
  sim_slot: number | null;
  api_key_encrypted: string;
  role: "active" | "backup" | "off";
  last_ok_at: Date | null;
  last_error_at: Date | null;
  last_error: string | null;
  sent_count: number;
  failed_count: number;
};

const roleName = { active: "Active", backup: "Backup", off: "Off" } as const;

/** Administrators: who sends SMS codes, a fast switch between SIMs, a test button and today's numbers. */
export async function SmsSection({ account }: SectionProps) {
  if (account.profile.role !== "admin") return null;
  const { dateTime } = await getI18n();
  const pool = authenticationPool();
  const [settingsResult, sendersResult, today] = await Promise.all([
    pool.query<{
      enabled: boolean;
      daily_cap: number;
      paused_at: Date | null;
      paused_reason: string | null;
      phone_signin: boolean;
    }>(
      "select enabled,daily_cap,paused_at,paused_reason,phone_signin from private.sms_settings",
    ),
    pool.query<Sender>(
      "select id,label,device_id,sim_slot,api_key_encrypted,role,last_ok_at,last_error_at,last_error,sent_count,failed_count from private.sms_senders order by case role when 'active' then 0 when 'backup' then 1 else 2 end, created_at",
    ),
    pool.query<{ codes: number; sent: number; failed: number }>(
      `select (select count(*)::int from private.email_challenges where channel='sms' and created_at>=date_trunc('day',now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi') as codes,
              (select count(*) filter (where ok)::int from private.sms_attempts where created_at>=date_trunc('day',now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi') as sent,
              (select count(*) filter (where not ok)::int from private.sms_attempts where created_at>=date_trunc('day',now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi') as failed`,
    ),
  ]);
  const settings = settingsResult.rows[0];
  const senders = sendersResult.rows;
  const stats = today.rows[0];
  // Ask textbee when each phone last checked in (5 s each, side by side; no answer shows "unknown").
  const seen = await Promise.all(
    senders.map((s) => {
      try {
        return textbeeLastSeen({
          apiKey: openSecret(s.api_key_encrypted),
          deviceId: s.device_id,
        });
      } catch {
        return Promise.resolve(null);
      }
    }),
  );
  const state = !settings?.enabled
    ? "Off"
    : settings.paused_at
      ? "Paused"
      : senders.some((s) => s.role === "active") || envSender()
        ? "On"
        : "No sender";
  return (
    <>
      <PageHeading
        eyebrow="Settings"
        title="SMS codes"
        description="Choose which phone sends sign-in codes by SMS, switch to another SIM in seconds, and see today's numbers. When SMS can't send, people are asked to use email instead."
      />
      <div className="metric-grid mb-6">
        <TrendTile label="SMS codes" value={state} />
        <TrendTile label="Codes today" value={stats?.codes ?? 0} />
        <TrendTile
          label="Sent / failed today"
          value={`${stats?.sent ?? 0} / ${stats?.failed ?? 0}`}
        />
        <TrendTile
          label="Left today"
          value={`${Math.max(0, (settings?.daily_cap ?? 0) - (stats?.codes ?? 0))} of ${settings?.daily_cap ?? 0}`}
        />
      </div>
      <Panel
        title={
          settings?.phone_signin
            ? "Mobile number sign-in: On"
            : "Mobile number sign-in: Off"
        }
        className="mb-6"
      >
        <p className="hint">
          {settings?.phone_signin
            ? "People can sign up with a mobile number and choose SMS codes. Professionals need a verified mobile before approval."
            : "Off: sign-up, sign-in and Settings are email only, exactly as before, and professionals are approved without a mobile number. Turn on when you have an SMS sender ready. Nothing is deleted while off."}
        </p>
        <SecurityForm
          action={switchPhoneSignIn}
          label={
            settings?.phone_signin
              ? "Turn mobile sign-in off"
              : "Turn mobile sign-in on"
          }
        >
          <input
            type="hidden"
            name="on"
            value={settings?.phone_signin ? "false" : "true"}
          />
          <PasswordField />
        </SecurityForm>
      </Panel>
      {settings?.paused_at && (
        <p className="notice error mb-6" role="alert">
          SMS paused automatically at{" "}
          {dateTime(settings.paused_at.toISOString())}
          {settings.paused_reason ? `: ${settings.paused_reason}` : ""}. People
          get codes by email meanwhile. Check the phone, then make a working
          sender active or switch SMS on again.
        </p>
      )}
      <div className="grid-2">
        <Panel
          title="Senders"
          description="The active phone sends every SMS code. If it fails, the backup tries straight away."
        >
          {senders.length === 0 && (
            <p className="muted">
              No sender yet.{" "}
              {envSender()
                ? "The server's SMS_API_KEY setting is used until you add one."
                : "Add one below."}
            </p>
          )}
          <div className="security-list">
            {senders.map((s, index) => (
              <div className="security-item" key={s.id}>
                <p className="flex items-center gap-2">
                  <Radio size={16} aria-hidden="true" />
                  <strong>{s.label}</strong>
                  <Badge
                    status={
                      s.role === "active"
                        ? "Verified"
                        : s.role === "backup"
                          ? "Pending"
                          : "Cancelled"
                    }
                    label={roleName[s.role]}
                  />
                </p>
                <p className="hint">
                  Phone last online:{" "}
                  {seen[index]
                    ? dateTime(seen[index].toISOString())
                    : "unknown"}
                  {" · "}Sent {s.sent_count}, failed {s.failed_count}
                  {s.sim_slot !== null && ` · SIM ${s.sim_slot + 1}`}
                </p>
                {s.last_error && s.last_error_at && (
                  <p className="hint">
                    Last problem {dateTime(s.last_error_at.toISOString())}:{" "}
                    {s.last_error}
                  </p>
                )}
                <details>
                  <summary>Switch</summary>
                  <SecurityForm action={setSmsSenderRole} label="Save">
                    <input type="hidden" name="id" value={s.id} />
                    <label>
                      Make this sender
                      <select
                        name="role"
                        defaultValue={s.role === "active" ? "backup" : "active"}
                      >
                        <option value="active">Active (sends all codes)</option>
                        <option value="backup">Backup</option>
                        <option value="off">Off</option>
                        <option value="delete">Delete</option>
                      </select>
                    </label>
                    <PasswordField />
                  </SecurityForm>
                </details>
                <details>
                  <summary>Send a test SMS</summary>
                  <SecurityForm action={testSmsSender} label="Send test SMS">
                    <input type="hidden" name="id" value={s.id} />
                    <label>
                      To mobile number
                      <input
                        name="to"
                        type="tel"
                        inputMode="tel"
                        placeholder="0300 1234567"
                        maxLength={16}
                        required
                      />
                    </label>
                    <PasswordField />
                  </SecurityForm>
                </details>
                <details>
                  <summary>Change details or API key</summary>
                  <SecurityForm
                    action={saveSmsSender}
                    label="Save sender"
                    otp="sms-sender"
                  >
                    <SenderFields sender={s} />
                  </SecurityForm>
                </details>
              </div>
            ))}
          </div>
        </Panel>
        <div className="grid gap-6">
          <Panel title="SMS on or off">
            <p className="hint">
              Off: everyone gets codes by email. Turning SMS on also ends an
              automatic pause.
            </p>
            <SecurityForm
              action={switchSms}
              label={settings?.enabled ? "Turn SMS off" : "Turn SMS on"}
            >
              <input
                type="hidden"
                name="enabled"
                value={settings?.enabled ? "false" : "true"}
              />
              <PasswordField />
            </SecurityForm>
          </Panel>
          <Panel title="Add a sender">
            <SecurityForm
              action={saveSmsSender}
              label="Add sender"
              otp="sms-sender"
            >
              <SenderFields />
            </SecurityForm>
          </Panel>
          <Panel title="Daily limit">
            <p className="hint">
              Stops SMS codes for the day after this many (protects your SIM
              bundle). Email codes keep working.
            </p>
            <SecurityForm
              action={saveSmsLimit}
              label="Save limit"
              otp="sms-settings"
            >
              <input
                type="hidden"
                name="p_enabled"
                value={settings?.enabled ? "true" : "false"}
              />
              <label>
                SMS codes per day
                <input
                  name="p_daily_cap"
                  type="number"
                  min={1}
                  max={10000}
                  defaultValue={settings?.daily_cap ?? 300}
                  required
                />
              </label>
              <PasswordField />
            </SecurityForm>
          </Panel>
          <Panel title="How it's protected">
            <p className="flex gap-2">
              <ShieldCheck size={18} aria-hidden="true" />
              <span className="hint">
                Keys are stored encrypted and never shown again. Switching needs
                your password; new keys and the limit also need an email code.
                Every change is in the audit log. SMS codes cannot approve
                administrator actions.
              </span>
            </p>
            <p className="flex gap-2">
              <MessageSquareText size={18} aria-hidden="true" />
              <span className="hint">
                Messages start with “CareAtHome:”. A personal SIM shows its own
                number as the sender; a branded name needs a business SMS
                package.
              </span>
            </p>
          </Panel>
        </div>
      </div>
    </>
  );
}

function SenderFields({ sender }: { sender?: Sender }) {
  return (
    <>
      {sender && <input type="hidden" name="p_id" value={sender.id} />}
      <label>
        Name
        <input
          name="p_label"
          defaultValue={sender?.label ?? ""}
          placeholder="Jazz SIM, My phone"
          minLength={2}
          maxLength={60}
          required
        />
      </label>
      <label>
        textbee device ID
        <input
          name="p_device"
          defaultValue={sender?.device_id ?? ""}
          pattern="[A-Za-z0-9_\-]{0,100}"
          maxLength={100}
        />
        <small>
          From the textbee dashboard. Leave empty to use the account&apos;s
          default phone.
        </small>
      </label>
      <label>
        SIM
        <select
          name="p_slot"
          defaultValue={
            sender?.sim_slot === null || sender?.sim_slot === undefined
              ? ""
              : String(sender.sim_slot)
          }
        >
          <option value="">Phone&apos;s default SIM</option>
          <option value="0">SIM 1</option>
          <option value="1">SIM 2</option>
        </select>
      </label>
      <label>
        API key
        <input
          name="p_key"
          type="password"
          autoComplete="off"
          maxLength={500}
          required={!sender}
        />
        <small>
          {sender
            ? "Leave empty to keep the saved key."
            : "From the textbee app or dashboard."}
        </small>
      </label>
      <PasswordField />
    </>
  );
}
