import { brand } from "@/lib/brand";
import { PageHeading, Panel, Empty, ActionForm } from "@/components/care-ui";
import { money } from "@/lib/utils";
import { dateTime } from "@/lib/format";
import type { SectionProps } from "./types";
import { CommissionPanel, loadCommission } from "@/components/commission-panel";

type Balance = {
  provider_id: string;
  provider_name: string;
  owed_minor: number;
  open_entries: number;
  has_account: boolean;
  last_payout_at: string | null;
};

/** Administrators: what each professional is owed, their payout account (audited) and recording payouts. */
export async function PayoutsSection({ account }: SectionProps) {
  const { client } = account;
  const [{ data: config }, { data, error }, commission] = await Promise.all([
    client.from("settings").select("timezone,currency").single(),
    client.rpc("payout_balances", {}),
    loadCommission(client),
  ]);
  const tz = config?.timezone ?? "Asia/Karachi";
  const currency = config?.currency ?? "PKR";
  const balances = (Array.isArray(data) ? data : []) as Balance[];
  const owed = balances.filter((b) => Number(b.owed_minor) > 0);
  const accounts = await Promise.all(
    owed
      .filter((b) => b.has_account)
      .map(async (b) => {
        const r = await client.rpc("payout_account_for", {
          p_provider: b.provider_id,
        });
        return [
          b.provider_id,
          (Array.isArray(r.data) ? r.data[0] : null) as {
            method: string;
            account_title: string;
            account_number: string;
          } | null,
        ] as const;
      }),
  );
  const accountOf = new Map(accounts);
  return (
    <>
      <PageHeading
        title="Payouts"
        description={`Commission: ${Number(commission.current?.percent ?? 0)}% of each new visit. Record each payout after sending it by bank or wallet.`}
      />
      <CommissionPanel client={client} timezone={tz} currency={currency} />
      <Panel
        title="Waiting to be paid out"
        description="Viewing payout accounts is recorded in the audit log."
      >
        {error ? (
          <p className="notice error">
            Balances could not be loaded. Please refresh.
          </p>
        ) : owed.length ? (
          <ul className="stack">
            {owed.map((b) => {
              const acct = accountOf.get(b.provider_id);
              return (
                <li key={b.provider_id} className="security-item">
                  <div className="security-row">
                    <strong>{b.provider_name}</strong>
                    <strong>{money(Number(b.owed_minor), currency)}</strong>
                  </div>
                  <p className="muted text-xs">
                    {b.open_entries} open entries
                    {b.last_payout_at
                      ? ` · last payout ${dateTime(b.last_payout_at, tz)}`
                      : " · no payouts yet"}
                  </p>
                  {acct ? (
                    <>
                      <p className="text-sm">
                        {acct.method} · {acct.account_title} ·{" "}
                        {acct.account_number}
                      </p>
                      <ActionForm
                        op="payout"
                        fields={{ p_provider: b.provider_id }}
                        back="/dashboard/payouts"
                        label="Record payout"
                      >
                        <label>
                          Transfer reference
                          <input
                            name="p_reference"
                            minLength={3}
                            maxLength={100}
                            required
                            placeholder="e.g. bank transaction ID"
                          />
                        </label>
                      </ActionForm>
                    </>
                  ) : (
                    <p className="notice">
                      This professional has not added a payout account yet.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty
            kind="money"
            title="Nothing to pay out"
            description="Online payments for visits appear here until they are paid out."
          />
        )}
      </Panel>
      {balances.some((b) => Number(b.owed_minor) < 0) && (
        <Panel title={"Owed back to " + brand.name}>
          <ul className="stack">
            {balances
              .filter((b) => Number(b.owed_minor) < 0)
              .map((b) => (
                <li key={b.provider_id} className="security-item">
                  {b.provider_name} · {money(-Number(b.owed_minor), currency)}{" "}
                  (refunds after payout or commission on cash)
                </li>
              ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
