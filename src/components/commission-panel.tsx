import { brand } from "@/lib/brand";
import { ActionForm, Badge, Panel } from "@/components/care-ui";
import { money } from "@/lib/utils";
import type { SectionProps } from "@/modules/care/screens/types";

type DataClient = SectionProps["account"]["client"];

export type CommissionRate = {
  id: string;
  percent: number | string;
  starts_at: string;
  reason: string;
  set_by: string | null;
  created_at: string;
  cancelled_at: string | null;
  state: "current" | "scheduled" | "past" | "cancelled";
};

const pct = (v: number | string) =>
  `${Number(v).toLocaleString("en", { maximumFractionDigits: 2 })}%`;

/** "1 Jan 2027": changes start at midnight, so the day is what matters. */
export function rateDay(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export async function loadCommission(client: DataClient) {
  const { data } = await client.rpc("commission_schedule", {});
  const rates = (Array.isArray(data) ? data : []) as CommissionRate[];
  return {
    rates,
    current: rates.find((r) => r.state === "current"),
    next: rates.find((r) => r.state === "scheduled"),
  };
}

/** What a professional receives and what CareAtHome keeps on one visit at a given rate. */
function Split({
  price,
  percent,
  currency,
}: {
  price: number;
  percent: number;
  currency: string;
}) {
  const keep = Math.round((price * percent) / 100);
  return (
    <span>
      On a {money(price, currency)} visit: professional receives{" "}
      <strong>{money(price - keep, currency)}</strong>, {brand.name} keeps{" "}
      <strong>{money(keep, currency)}</strong>.
    </span>
  );
}

/**
 * Administrators: the rate in force, any scheduled change (with cancel), a form to schedule a new
 * rate (password and email code required), and the full history.
 */
export async function CommissionPanel({
  client,
  timezone,
  currency,
}: {
  client: DataClient;
  timezone: string;
  currency: string;
}) {
  const [{ rates, current, next }, services] = await Promise.all([
    loadCommission(client),
    client.from("services").select("price_minor").limit(1),
  ]);
  const price = Number(
    (services.data as { price_minor: number }[] | null)?.[0]?.price_minor ??
      350000,
  );
  const now = Number(current?.percent ?? 0);
  return (
    <Panel
      id="commission"
      title="Commission"
      description={`What ${brand.name} keeps from each visit. Each visit keeps the rate in force when it was booked.`}
    >
      <div className="commission-now">
        <div>
          <small>In force now</small>
          <strong>{pct(now)}</strong>
          <span>
            {current
              ? `Since ${rateDay(current.starts_at, timezone)} · ${current.reason}`
              : ""}
          </span>
        </div>
        <p className="muted">
          <Split price={price} percent={now} currency={currency} />
        </p>
      </div>
      {next && (
        <div className="commission-next" role="status">
          <div>
            <strong>
              Changes to {pct(next.percent)} on{" "}
              {rateDay(next.starts_at, timezone)}
            </strong>
            <span>
              {next.reason} · Professionals have been notified.{" "}
              <Split
                price={price}
                percent={Number(next.percent)}
                currency={currency}
              />
            </span>
          </div>
          <ActionForm
            op="commission-cancel"
            fields={{ p_id: next.id }}
            label="Cancel change"
            variant="outline"
            back="/dashboard/payouts#commission"
          />
        </div>
      )}
      {!next && (
        <details className="commission-change">
          <summary>Change the commission</summary>
          <ActionForm
            op="commission"
            label="Schedule change"
            back="/dashboard/payouts#commission"
          >
            <div className="form-row">
              <label>
                New rate, %
                <input
                  name="p_percent"
                  type="number"
                  min={0}
                  max={50}
                  step={0.01}
                  required
                />
              </label>
              <label>
                Starts on
                <input name="p_starts_at" type="date" />
              </label>
            </div>
            <label>
              Reason (shown to professionals)
              <input name="p_reason" minLength={3} maxLength={300} required />
            </label>
            <small>
              Leave the date empty to start at once. A lower rate can start at
              once; a higher rate needs at least 7 days&apos; notice. Every
              verified professional is notified by app and email. Visits already
              booked keep their rate.
            </small>
          </ActionForm>
        </details>
      )}
      <div className="commission-history">
        <h3>History</h3>
        <table>
          <thead>
            <tr>
              <th scope="col">Rate</th>
              <th scope="col">From</th>
              <th scope="col">Reason</th>
              <th scope="col">Set by</th>
              <th scope="col">
                <span className="sr-only">State</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rates.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong>{pct(r.percent)}</strong>
                </td>
                <td>{rateDay(r.starts_at, timezone)}</td>
                <td>{r.reason}</td>
                <td>{r.set_by ?? "System"}</td>
                <td>
                  <Badge
                    status={
                      r.state === "current"
                        ? "Confirmed"
                        : r.state === "cancelled"
                          ? "Cancelled"
                          : r.state === "scheduled"
                            ? "Pending"
                            : "Completed"
                    }
                    label={
                      r.state === "current"
                        ? "In force"
                        : r.state === "scheduled"
                          ? "Scheduled"
                          : r.state === "cancelled"
                            ? "Cancelled"
                            : "Earlier"
                    }
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
