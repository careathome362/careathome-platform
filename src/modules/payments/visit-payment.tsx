import { brand } from "@/lib/brand";
import Link from "next/link";
import { Panel, ActionForm } from "@/components/care-ui";
import { SubmitButton } from "@/components/submit-button";
import { money } from "@/lib/utils";
import { getI18n } from "@/i18n/server";
import type { MessageKey } from "@/i18n/messages/en";
import { startPayment } from "./ledger-actions";
import { demoMethods } from "./methods";
import { paymentMode } from "./safepay";
import { DirectPayment, type DirectClient } from "./direct-payment";

type Payment = {
  id: string;
  status: string;
  method: string;
  environment: string;
  amount_minor: number;
  supplies_minor?: number | null;
  currency: string;
  receipt_number: string | null;
  patient_paid_at?: string | null;
  patient_method?: string | null;
  patient_reference?: string | null;
} | null;
type Visit = {
  id: string;
  status: string;
  price_minor: number;
  currency: string;
  accepted_at: string | null;
  commission_percent?: number | string | null;
};

const payable = ["Confirmed", "In Progress", "Completed"];

/** The visit page's payment panel: pay online or in cash (patient), record cash received (professional). */
export async function VisitPayment({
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
  client?: DirectClient;
}) {
  const { t } = await getI18n();
  const price = money(visit.price_minor, visit.currency);
  const method = (m: string) => t(("method:" + m) as MessageKey);
  if (role === "admin" || !payable.includes(visit.status)) return null;
  // Without a merchant account (the default), patients pay the professional directly and both confirm.
  if (
    paymentMode() === "simulation" &&
    client &&
    !(payment && ["Paid", "Refunded"].includes(payment.status))
  )
    return (
      <DirectPayment
        visit={visit}
        payment={payment}
        role={role}
        back={back}
        client={client}
      />
    );
  if (payment && ["Paid", "Refunded"].includes(payment.status))
    return (
      <Panel id="pay" title={t("visitPay.title")}>
        <p role="status">
          {t(
            payment.status === "Paid" ? "visitPay.paid" : "visitPay.refunded",
            {
              amount: money(
                payment.amount_minor + Number(payment.supplies_minor ?? 0),
                payment.currency,
              ),
              method: method(payment.method),
            },
          )}
          {Number(payment.supplies_minor ?? 0) > 0 && (
            <>
              {" "}
              (visit {money(payment.amount_minor, payment.currency)} + items{" "}
              {money(Number(payment.supplies_minor), payment.currency)})
            </>
          )}
          {payment.environment === "demo" && <> · {t("visitPay.demoTag")}</>}
        </p>
        {role === "provider" &&
          payment.status === "Paid" &&
          payment.environment === "offline" &&
          Number(visit.commission_percent ?? 0) > 0 && (
            <p className="muted text-sm">
              {brand.name} commission for this visit:{" "}
              {money(
                Math.round(
                  (payment.amount_minor * Number(visit.commission_percent)) /
                    100,
                ),
                payment.currency,
              )}{" "}
              ({Number(visit.commission_percent)}%).{" "}
              <Link className="text-link" href="/dashboard/commission">
                Pay commission
              </Link>
            </p>
          )}
        {payment.receipt_number && (
          <a
            className="text-link mt-2"
            href={"/api/payments/" + payment.id + "/receipt"}
          >
            {t("visitPay.receipt", { number: payment.receipt_number })}
          </a>
        )}
      </Panel>
    );
  if (role === "provider") {
    if (!visit.accepted_at) return null;
    return (
      <Panel title={t("visitPay.title")}>
        {["In Progress", "Completed"].includes(visit.status) ? (
          <ActionForm
            op="cash"
            fields={{ p_booking: visit.id }}
            back={back}
            label={t("visitPay.recordCash", { amount: price })}
          >
            <small>{t("visitPay.cashNote")}</small>
          </ActionForm>
        ) : (
          <p className="muted">{t("visitPay.proWaiting", { amount: price })}</p>
        )}
      </Panel>
    );
  }
  const pendingDemo =
    payment?.status === "Pending" && payment.environment === "demo";
  const methods = demoMethods(paymentMode());
  return (
    <Panel
      id="pay"
      title={t("visitPay.payTitle")}
      description={t("visitPay.amount", { amount: price })}
    >
      {payment?.status === "Failed" && (
        <p className="notice">{t("visitPay.failed")}</p>
      )}
      {pendingDemo && (
        <p className="notice">
          <Link
            className="text-link"
            href={"/dashboard/payments/demo/" + payment.id}
          >
            {t("visitPay.continue", { method: method(payment.method) })}
          </Link>
        </p>
      )}
      <form action={startPayment} className="form-stack">
        <input type="hidden" name="booking" value={visit.id} />
        <fieldset className="choice-list">
          <legend>{t("visitPay.choose")}</legend>
          {methods.map((m, i) => (
            <label key={m} className="check-label">
              <input
                type="radio"
                name="method"
                value={m}
                defaultChecked={i === 0}
                required
              />
              {method(m)}
            </label>
          ))}
        </fieldset>
        <SubmitButton>{t("visitPay.payNow", { amount: price })}</SubmitButton>
        <small className="muted">{t("visitPay.demoNote")}</small>
      </form>
      <p className="mt-4">
        <strong>{t("visitPay.cashTitle")}</strong> {t("visitPay.cashText")}
      </p>
    </Panel>
  );
}
