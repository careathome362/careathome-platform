import Link from "next/link";
import { PageHeading, Panel, Empty, ActionForm } from "@/components/care-ui";
import { money } from "@/lib/utils";
import { getI18n } from "@/i18n/server";
import {
  changePercent,
  earningsTotals,
  payoutMethods,
} from "@/modules/payments/methods";
import { TrendTile } from "@/components/trend";
import type { MessageKey } from "@/i18n/messages/en";
import type { SectionProps } from "./types";
import { loadCommission, rateDay } from "@/components/commission-panel";

type Earning = {
  id: string;
  booking_id: string;
  kind: string;
  gross_minor: number;
  commission_percent: number | string;
  commission_minor: number;
  net_minor: number;
  held_by: string;
  payout_id: string | null;
  created_at: string;
};
type Payout = {
  id: string;
  amount_minor: number;
  method: string;
  reference: string;
  account_last4: string;
  paid_at: string;
};

/** SRS FR-055: what the professional has earned, what is waiting to be paid out, and where it goes. */
export async function EarningsSection({ account }: SectionProps) {
  const { client } = account;
  const { t, dateTime } = await getI18n();
  const [e, o, acct, standing, s] = await Promise.all([
    client
      .from("earnings")
      .select("*")
      .order("created_at", { ascending: false }),
    client.from("payouts").select("*").order("paid_at", { ascending: false }),
    client.rpc("my_payout_account", {}),
    client.rpc("commission_standing", {}),
    client.from("settings").select("timezone,currency").single(),
  ]);
  const { current: rate, next: change } = await loadCommission(client);
  const tz = s.data?.timezone ?? "Asia/Karachi";
  const currency = s.data?.currency ?? "PKR";
  const entries = (e.data ?? []) as Earning[];
  const payouts = (o.data ?? []) as Payout[];
  const current = (Array.isArray(acct.data) ? acct.data[0] : null) as {
    method: string;
    account_title: string;
    account_masked: string;
  } | null;
  const totals = earningsTotals(entries);
  const due = (Array.isArray(standing.data) ? standing.data[0] : null) as {
    unpaid_count: number;
    unpaid_minor: number;
    paused: boolean;
  } | null;
  const percent = Number(rate?.percent ?? 0);
  const free = percent === 0;
  return (
    <>
      <PageHeading
        title={t("earn.title")}
        description={
          free ? t("earn.noCommission") : t("earn.commission", { percent })
        }
      />
      {change && (
        <p className="notice" role="status">
          {t("earn.commissionChange", {
            percent: Number(change.percent),
            date: rateDay(change.starts_at, tz),
            reason: change.reason,
          })}
        </p>
      )}
      {due && Number(due.unpaid_count) > 0 && (
        <p className={"notice" + (due.paused ? " error" : "")} role="status">
          {due.paused
            ? "Your account is paused until you pay the commission due: "
            : "Commission due: "}
          <strong>{money(Number(due.unpaid_minor), currency)}</strong>.{" "}
          <Link className="text-link" href="/dashboard/commission">
            Pay commission
          </Link>
        </p>
      )}
      <div className="metric-grid">
        <TrendTile
          label={t("earn.week")}
          value={<bdi>{money(totals.week, currency)}</bdi>}
          change={changePercent(totals.week, totals.lastWeek)}
          compared={t("trend.vsLastWeek")}
        />
        <TrendTile
          label={t("earn.month")}
          value={<bdi>{money(totals.month, currency)}</bdi>}
          change={changePercent(totals.month, totals.lastMonth)}
          compared={t("trend.vsLastMonth")}
        />
        <TrendTile
          label={t("earn.all")}
          value={<bdi>{money(totals.all, currency)}</bdi>}
          series={totals.weeks}
        />
        <TrendTile
          label={t("earn.open")}
          value={<bdi>{money(totals.open, currency)}</bdi>}
        />
      </div>
      <div className="detail-grid">
        <Panel title={t("earn.visits")}>
          {entries.length ? (
            <ul className="stack">
              {entries.map((x) => (
                <li key={x.id} className="security-item">
                  <div className="security-row">
                    <strong>
                      <bdi>{money(x.net_minor, currency)}</bdi>
                      {x.kind === "reversal"
                        ? " · " + t("earn.refunded")
                        : x.kind === "cancellation_fee"
                          ? " · " + t("earn.cancellationFee")
                          : ""}
                    </strong>
                    <small>{dateTime(x.created_at, tz)}</small>
                  </div>
                  <p className="muted text-xs">
                    {t("earn.breakdown", {
                      gross: money(x.gross_minor, currency),
                      commission: money(x.commission_minor, currency),
                    })}{" "}
                    ·{" "}
                    {t(
                      x.held_by === "professional" ? "earn.cash" : "earn.held",
                    )}{" "}
                    · {t(x.payout_id ? "earn.paidOut" : "earn.waiting")}
                  </p>
                  <Link
                    className="text-link"
                    href={"/dashboard/bookings/" + x.booking_id}
                  >
                    {t("card.view")}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty
              kind="money"
              title={t("earn.emptyTitle")}
              description={t("earn.emptyText")}
            />
          )}
        </Panel>
        <div className="stack">
          <Panel title={t("earn.payouts")}>
            {payouts.length ? (
              <ul className="stack">
                {payouts.map((p) => (
                  <li key={p.id} className="security-item">
                    <strong>
                      <bdi>{money(p.amount_minor, currency)}</bdi>
                    </strong>
                    <p className="muted text-xs">
                      {dateTime(p.paid_at, tz)} ·{" "}
                      {t(("method:" + p.method) as MessageKey)} ••
                      {p.account_last4} ·{" "}
                      {t("earn.reference", { reference: p.reference })}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted text-xs">{t("earn.noPayouts")}</p>
            )}
          </Panel>
          <Panel title={t("earn.account")}>
            {current && (
              <p className="mb-4">
                {t(("method:" + current.method) as MessageKey)} ·{" "}
                {current.account_title} · <bdi>{current.account_masked}</bdi>
              </p>
            )}
            <ActionForm
              op="payout_account"
              back="/dashboard/earnings"
              label={current ? t("earn.updateAccount") : t("earn.saveAccount")}
            >
              <label>
                {t("earn.method")}
                <select
                  name="p_method"
                  defaultValue={current?.method ?? "Bank transfer"}
                >
                  {payoutMethods.map((m) => (
                    <option key={m} value={m}>
                      {t(("method:" + m) as MessageKey)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("earn.accountTitle")}
                <input
                  name="p_title"
                  defaultValue={current?.account_title}
                  minLength={2}
                  maxLength={100}
                  required
                />
              </label>
              <label>
                {t("earn.number")}
                <input
                  name="p_number"
                  inputMode="text"
                  placeholder="PK36SCBL… or 03001234567"
                  maxLength={40}
                  required
                />
              </label>
              <small className="muted">{t("earn.accountHint")}</small>
            </ActionForm>
          </Panel>
        </div>
      </div>
    </>
  );
}
