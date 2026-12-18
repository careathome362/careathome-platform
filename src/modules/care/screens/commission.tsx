import { brand } from "@/lib/brand";
import Link from "next/link";
import { PageHeading, Panel, Empty, Badge } from "@/components/care-ui";
import { CopyButton } from "@/components/copy-button";
import { SubmitButton } from "@/components/submit-button";
import { money } from "@/lib/utils";
import { dateTime } from "@/lib/format";
import { submitCommission } from "@/modules/commission/actions";
import type { SectionProps } from "./types";

type Due = {
  earning_id: string;
  booking_id: string;
  visit_at: string;
  service: string;
  patient: string;
  gross_minor: number;
  commission_percent: number;
  commission_minor: number;
  waiting: boolean;
};
type Standing = {
  unpaid_count: number;
  unpaid_minor: number;
  waiting_minor: number;
  pause_after: number;
  paused: boolean;
};
export type OwnerAccount = {
  id: string;
  kind: string;
  account_title: string;
  account_number: string;
  bank_name: string | null;
  iban: string | null;
  active: boolean;
  updated_at: string;
};
type History = {
  id: string;
  amount_minor: number;
  method: string;
  account: string;
  reference: string;
  status: string;
  note: string | null;
  created_at: string;
  visits: number;
  has_proof: boolean;
};

/** The account card shared by the professional's page and the admin page. */
export function OwnerAccountCard({ a }: { a: OwnerAccount }) {
  return (
    <div className={"owner-account" + (a.active ? "" : " is-off")}>
      <span className="pay-account-kind">
        {a.kind}
        {a.bank_name ? " · " + a.bank_name : ""}
      </span>
      <strong className="pay-account-number">{a.account_number}</strong>
      <span className="muted">{a.account_title}</span>
      {a.iban && (
        <span className="owner-iban">
          IBAN <code>{a.iban}</code>
        </span>
      )}
      <div className="owner-copy">
        <CopyButton value={a.account_number} label="account number" />
        {a.iban && <CopyButton value={a.iban} label="IBAN" />}
      </div>
    </div>
  );
}

/** Professionals: commission owed on payments received directly, how to pay it, and the history. */
export async function CommissionSection({ account }: SectionProps) {
  const { client } = account;
  const [{ data: config }, dues, standing, accounts, history] =
    await Promise.all([
      client.from("settings").select("timezone,currency").single(),
      client.rpc("commission_dues", {}),
      client.rpc("commission_standing", {}),
      client.rpc("owner_accounts", {}),
      client.rpc("commission_payments", {}),
    ]);
  const tz = config?.timezone ?? "Asia/Karachi";
  const currency = config?.currency ?? "PKR";
  const all = (Array.isArray(dues.data) ? dues.data : []) as Due[];
  const unpaid = all.filter((d) => !d.waiting);
  const s = (
    Array.isArray(standing.data) ? standing.data[0] : null
  ) as Standing | null;
  const owners = (
    Array.isArray(accounts.data) ? accounts.data : []
  ) as OwnerAccount[];
  const past = (Array.isArray(history.data) ? history.data : []) as History[];
  const count = Number(s?.unpaid_count ?? 0);
  const limit = Number(s?.pause_after ?? 3);
  const owed = Number(s?.unpaid_minor ?? 0);
  const waiting = Number(s?.waiting_minor ?? 0);
  return (
    <>
      <PageHeading
        title="Commission"
        description={`Patients pay you directly. ${brand.name}'s commission on each visit is worked out on the final agreed price.`}
      />
      <section
        className={
          "commission-hero" +
          (s?.paused
            ? " is-paused"
            : count >= limit - 1 && count > 0
              ? " is-warn"
              : "")
        }
        aria-live="polite"
      >
        <div>
          <span className="commission-hero-label">
            {s?.paused
              ? "Account paused"
              : count
                ? "Commission due"
                : "All paid up"}
          </span>
          <strong className="commission-hero-amount">
            {money(owed, currency)}
          </strong>
          <span>
            {s?.paused
              ? `Pay the commission below to receive new requests again. Visits already confirmed go ahead.`
              : count
                ? `${count} of ${limit} unpaid visits. At ${limit} your account is paused until you pay.`
                : "Nothing to pay right now. Thank you."}
          </span>
        </div>
        <div
          className="commission-meter"
          aria-label={`${count} of ${limit} unpaid visits`}
        >
          {Array.from({ length: limit }, (_, i) => (
            <span key={i} className={i < count ? "is-on" : ""} />
          ))}
        </div>
        {waiting > 0 && (
          <p className="commission-waiting">
            {money(waiting, currency)} sent and waiting for {brand.name} to
            check. It does not count as unpaid.
          </p>
        )}
      </section>

      {unpaid.length > 0 && (
        <Panel
          id="pay-commission"
          title="Pay your commission"
          description={`1. Send the amount to one of ${brand.name}'s accounts. 2. Choose the visits, enter the transaction ID and add the screenshot.`}
        >
          {owners.length ? (
            <div className="owner-accounts">
              {owners.map((a) => (
                <OwnerAccountCard key={a.id} a={a} />
              ))}
            </div>
          ) : (
            <p className="notice">
              {brand.name} has not added its payment accounts yet. Please
              contact support.
            </p>
          )}
          <form
            action={submitCommission}
            className="form-stack mt-4"
            encType="multipart/form-data"
          >
            <fieldset className="due-list">
              <legend>Visits you are paying for</legend>
              {unpaid.map((d) => (
                <label key={d.earning_id} className="due-row">
                  <input
                    type="checkbox"
                    name="earning"
                    value={d.earning_id}
                    defaultChecked
                  />
                  <span className="due-main">
                    <strong>
                      {d.service} · {d.patient}
                    </strong>
                    <span className="muted text-xs">
                      {dateTime(d.visit_at, tz)} ·{" "}
                      {Number(d.commission_percent)}% of{" "}
                      {money(d.gross_minor, currency)}
                    </span>
                  </span>
                  <strong>{money(d.commission_minor, currency)}</strong>
                </label>
              ))}
            </fieldset>
            {owners.length > 0 && (
              <label>
                Paid into
                <select name="account" required defaultValue={owners[0].id}>
                  {owners.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.kind} · {a.account_title} · {a.account_number}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Transaction ID
              <input
                name="reference"
                required
                minLength={3}
                maxLength={60}
                pattern="[A-Za-z0-9 ._/\-]+"
                autoComplete="off"
                placeholder="From your Easypaisa, JazzCash or bank message"
              />
            </label>
            <label>
              Screenshot of the payment
              <input
                name="proof"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                required
              />
            </label>
            <small className="muted">
              Only you and {brand.name}&rsquo;s administrators can see the
              screenshot.
            </small>
            <SubmitButton>Send for checking</SubmitButton>
          </form>
        </Panel>
      )}

      <Panel title="History">
        {past.length ? (
          <ul className="stack">
            {past.map((p) => (
              <li key={p.id} className="security-item">
                <div className="security-row">
                  <strong>
                    {p.method === "Waived"
                      ? "Waived"
                      : money(p.amount_minor, currency)}
                  </strong>
                  <Badge
                    status={p.status}
                    label={
                      p.status === "Pending" ? "Waiting for check" : undefined
                    }
                  />
                </div>
                <p className="muted text-xs">
                  {dateTime(p.created_at, tz)} · {p.visits} visit
                  {p.visits === 1 ? "" : "s"}
                  {p.method !== "Waived" && (
                    <>
                      {" "}
                      · {p.account} · ID {p.reference}
                    </>
                  )}
                  {p.has_proof && (
                    <>
                      {" "}
                      ·{" "}
                      <Link
                        className="text-link"
                        href={`/api/commission-proofs/${p.id}`}
                        target="_blank"
                      >
                        Screenshot
                      </Link>
                    </>
                  )}
                </p>
                {p.note && <p className="text-sm">{p.note}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <Empty
            title="No commission payments yet"
            description="Commission you pay appears here, with its check result."
            kind="money"
          />
        )}
      </Panel>
    </>
  );
}
