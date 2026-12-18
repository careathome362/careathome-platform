import { Panel, ActionForm } from "@/components/care-ui";
import { CopyButton } from "@/components/copy-button";
import { money } from "@/lib/utils";
import type { SectionProps } from "@/modules/care/screens/types";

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
    return (
      <Panel
        id="pay"
        title={patientSaid ? "Check your account" : "Payment"}
        description={
          percent > 0
            ? `CareAtHome commission on this visit: ${money(Math.round((visit.price_minor * percent) / 100), visit.currency)} (${percent}% of ${price}).`
            : undefined
        }
      >
        {patientSaid ? (
          <div className="pay-claim" role="status">
            <strong>
              The patient says they paid {price} by {patientSaid.patient_method}
            </strong>
            {patientSaid.patient_reference && (
              <span>Transaction ID: {patientSaid.patient_reference}</span>
            )}
          </div>
        ) : (
          <p className="muted">
            When you receive {price}, confirm it here. The patient gets a
            receipt.
          </p>
        )}
        <ActionForm
          op="received"
          fields={{ p_booking: visit.id }}
          back={back}
          label={`Received ${price}`}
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
  if (patientSaid)
    return (
      <Panel title="Payment">
        <div className="pay-claim" role="status">
          <strong>
            You marked {price} as paid by {patientSaid.patient_method}
          </strong>
          <span>
            Waiting for {first} to confirm. You will get a receipt as soon as
            they do.
          </span>
        </div>
      </Panel>
    );
  return (
    <Panel title={`Pay ${first} ${price}`}>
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
          Send <strong>{price}</strong> from your wallet or bank app, or pay in
          cash.
        </li>
        <li>Tap “I’ve paid” below. {first} confirms when it arrives.</li>
      </ol>
      <ActionForm
        op="mark_paid"
        fields={{ p_booking: visit.id }}
        back={back}
        label={`I’ve paid ${price}`}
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
      </ActionForm>
    </Panel>
  );
}
