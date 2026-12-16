import { getI18n } from "@/i18n/server";
import Link from "next/link";
import { Panel } from "@/components/care-ui";
import { SubmitButton } from "@/components/submit-button";
import { money } from "@/lib/utils";
import { startCheckout } from "./actions";
import { paymentMode } from "./safepay";
import type { db } from "@/lib/database/server";
export const gatewayColumns =
  "id,booking_id,amount_minor,currency,environment,status,refunded_minor,created_at,updated_at";
export async function CheckoutPanel({
  client,
  booking,
  payable,
}: {
  client: Awaited<ReturnType<typeof db>>;
  booking: string;
  payable: boolean;
}) {
  const { t, status } = await getI18n();
  const { data: payment, error } = await client
    .from("gateway_payments")
    .select(gatewayColumns)
    .eq("booking_id", booking)
    .maybeSingle();
  if (error)
    return (
      <Panel title={t("pay.panelTitle")}>
        <p>{t("pay.panelUnavailable")}</p>
      </Panel>
    );
  const mode = paymentMode();
  if (mode === "simulation" && !payment) return null;
  return (
    <Panel title={t("pay.panelTitle")}>
      <p className="notice">
        {mode === "safepay_sandbox" || payment?.environment === "sandbox"
          ? t("pay.sandboxNote")
          : t("pay.safepayNote")}
      </p>
      {payment && (
        <p role="status">
          {status(payment.status)} ·{" "}
          <bdi>{money(payment.amount_minor, payment.currency)}</bdi>
          {payment.refunded_minor > 0 && (
            <>
              {" "}
              ·{" "}
              {t("pay.refunded", {
                amount: money(payment.refunded_minor, payment.currency),
              })}
            </>
          )}
        </p>
      )}
      {payable &&
        mode !== "simulation" &&
        (!payment ||
          ["Initializing", "Pending", "Failed"].includes(payment.status)) && (
          <form action={startCheckout}>
            <input type="hidden" name="booking" value={booking} />
            <SubmitButton>
              {payment ? t("pay.continue") : t("pay.pay")}
            </SubmitButton>
          </form>
        )}
      <p className="muted mt-3">{t("pay.confirmNote")}</p>
      <Link className="text-link" href="/dashboard/support">
        {t("pay.help")}
      </Link>
    </Panel>
  );
}
