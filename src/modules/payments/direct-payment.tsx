import { brand } from "@/lib/brand";
import { Panel, ActionForm } from "@/components/care-ui";
import { CopyButton } from "@/components/copy-button";
import { money } from "@/lib/utils";
import type { SectionProps } from "@/modules/care/screens/types";
import { loadSupplies } from "@/modules/supplies/panel";

export type DirectClient = SectionProps["account"]["client"];
export const directMethods = [
  "Easypaisa",
  "JazzCash",
  "Bank transfer",
  "Cash",
] as const;

type Visit = {
  id: string;
  status: string;
  price_minor: number;
  currency: string;
  accepted_at: string | null;
  commission_percent?: number | string | null;
};
type Payment = {
  status: string;
  patient_paid_at?: string | null;
  patient_method?: string | null;
  patient_reference?: string | null;
} | null;
type Details = {
  visit_minor?: number | null;
  supplies_minor?: number | null;
  amount_minor?: number | null;
  method: string | null;
  account_title: string | null;
  account_number: string | null;
  professional: string | null;
};

const started = ["In Progress", "Completed"];

function MethodChoice({ initial }: { initial?: string | null }) {
  return (
    <fieldset className="pay-methods">
      <legend>How did you pay?</legend>
      {directMethods.map((m, i) => (
        <label key={m} className="pay-method">
          <input
            type="radio"
            name="p_method"
            value={m}
            required
            defaultChecked={initial ? initial === m : i === 0}
          />
          <span>{m}</span>
        </label>
      ))}
    </fieldset>
  );
}

/**
 * Paying the professional directly (no merchant account): the patient sees the professional's own wallet or
 * bank account, pays, and taps "I've paid"; the professional taps "Received". Both taps are recorded.
 */
export async function DirectPayment({
  visit,
  payment,
  role,
  back,
  client,
}: {
  visit: Visit;
  payment: Payment;
  role: "patient" | "provider" | "admin";
  back: string;
  client: DirectClient;
}) {
  const price = money(visit.price_minor, visit.currency);
  const percent = Number(visit.commission_percent ?? 0);
  const patientSaid = payment?.patient_paid_at ? payment : null;
  if (role === "admin" || !visit.accepted_at) return null;

  if (role === "provider") {
    if (!started.includes(visit.status))
      return (
        <Panel id="pay" title="Payment">
          <p className="muted">
            The patient pays you {price} directly after the visit starts. Add
            your Easypaisa, JazzCash or bank account on Earnings so they can see
            it.
          </p>
        </Panel>
      );
    const supplies = await loadSupplies(client, visit.id);
    const total = money(visit.price_minor + supplies.total, visit.currency);
    const waitingOnItems =
      !patientSaid && supplies.pending + supplies.questioned > 0;
    return (
      <Panel
        id="pay"
        title={patientSaid ? "Check your account" : "Payment"}
        description={
          percent > 0
            ? `${brand.name} commission on this visit: ${money(Math.round((visit.price_minor * percent) / 100), visit.currency)} (${percent}% of ${price}).`
            : undefined
        }
      >
        {patientSaid ? (
          <div className="pay-claim" role="status">
            <strong>
              The patient says they paid {total} by {patientSaid.patient_method}
            </strong>
            {patientSaid.patient_reference && (
              <span>Transaction ID: {patientSaid.patient_reference}</span>
            )}
          </div>
        ) : (
          <p className="muted">
            When you receive {total}, confirm it here. The patient gets a
            receipt.
          </p>
        )}
        {supplies.total > 0 && (
          <PayBreakdown
            visit={price}
            items={money(supplies.total, visit.currency)}
            total={total}
          />
        )}
        {waitingOnItems ? (
          <p className="notice" role="status">
            {supplies.questioned > 0
              ? "The patient questioned an item. Remove it, or talk to them and ask them to approve it."
              : "Waiting for the patient to approve the items used. If they agreed in person, tap “Agreed in person” on each item."}
          </p>
        ) : (
          <ActionForm
            op="received"
            fields={{ p_booking: visit.id }}
            back={back}
            label={`Received ${total}`}
          >
            {patientSaid ? (
              <input
                type="hidden"
                name="p_method"
                value={patientSaid.patient_method ?? "Cash"}
              />
            ) : (
              <MethodChoice />
            )}
          </ActionForm>
        )}
      </Panel>
    );
  }

  // Patient
  if (!started.includes(visit.status))
    return (
      <Panel title="Payment">
        <p className="muted">
          You pay {price} directly to your professional after the visit starts,
          by Easypaisa, JazzCash, bank transfer or cash. No card details are
          needed.
        </p>
      </Panel>
    );
  const { data } = await client.rpc("pay_details", { p_booking: visit.id });
  const d = (Array.isArray(data) ? data[0] : null) as Details | null;
  const first = (d?.professional ?? "your professional").split(" ")[0];
  const supplies = await loadSupplies(client, visit.id);
  const itemsMinor = Number(d?.supplies_minor ?? supplies.total);
  const total = money(visit.price_minor + itemsMinor, visit.currency);
  if (patientSaid)
    return (
      <Panel title="Payment">
        <div className="pay-claim" role="status">
          <strong>
            You marked {total} as paid by {patientSaid.patient_method}
          </strong>
          <span>
            Waiting for {first} to confirm. You will get a receipt as soon as
            they do.
          </span>
        </div>
      </Panel>
    );
  return (
    <Panel title={`Pay ${first} ${total}`}>
      {itemsMinor > 0 && (
        <PayBreakdown
          visit={price}
          items={money(itemsMinor, visit.currency)}
          total={total}
        />
      )}
      {d?.account_number ? (
        <div className="pay-account">
          <span className="pay-account-kind">{d.method}</span>
          <strong className="pay-account-number">{d.account_number}</strong>
          <span className="muted">{d.account_title}</span>
          <CopyButton value={d.account_number} label="account number" />
        </div>
      ) : (
        <p className="notice">
          {first} has not added an account yet. Ask them for their Easypaisa or
          JazzCash number, or pay in cash.
        </p>
      )}
      <ol className="pay-steps">
        <li>
          Send <strong>{total}</strong> from your wallet or bank app, or pay in
          cash.
        </li>
        <li>Tap “I’ve paid” below. {first} confirms when it arrives.</li>
      </ol>
      {supplies.questioned > 0 ? (
        <p className="notice" role="status">
          You questioned an item used. Sort it out with {first} first: they can
          remove it, or you can approve it in Items used.
        </p>
      ) : (
        <ActionForm
          op="mark_paid"
          fields={{ p_booking: visit.id }}
          back={back}
          label={`I’ve paid ${total}`}
        >
          <MethodChoice initial={d?.method === "Raast" ? null : d?.method} />
          <label>
            Transaction ID (optional)
            <input
              name="p_reference"
              maxLength={60}
              autoComplete="off"
              placeholder="From your Easypaisa, JazzCash or bank message"
            />
          </label>
          {supplies.pending > 0 && (
            <small className="muted">
              This also approves the {supplies.pending} item
              {supplies.pending === 1 ? "" : "s"} listed in Items used.
            </small>
          )}
        </ActionForm>
      )}
    </Panel>
  );
}

/** Visit + items = total, for the one bill the patient pays (no commission on items). */
function PayBreakdown({
  visit,
  items,
  total,
}: {
  visit: string;
  items: string;
  total: string;
}) {
  return (
    <dl className="pay-breakdown">
      <div>
        <dt>Visit</dt>
        <dd>{visit}</dd>
      </div>
      <div>
        <dt>Items used</dt>
        <dd>{items}</dd>
      </div>
      <div className="pay-breakdown-total">
        <dt>Total</dt>
        <dd>{total}</dd>
      </div>
    </dl>
  );
}
