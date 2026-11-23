import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAccount } from "@/modules/accounts/session";
import { PageHeading, Panel } from "@/components/care-ui";
import { finishDemoPayment } from "@/modules/payments/ledger-actions";
import { money } from "@/lib/utils";
import { getI18n } from "@/i18n/server";
import type { MessageKey } from "@/i18n/messages/en";

/** CareAtHome's demonstration checkout, standing in for JazzCash, Easypaisa, Raast or a card until merchant accounts exist. */
export default async function DemoCheckout({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { client, profile } = await requireAccount();
  if (profile.role !== "patient") notFound();
  const { t } = await getI18n(profile.role);
  const { data: payment } = await client.from("payments").select("*").eq("id", id).maybeSingle();
  if (!payment || payment.environment !== "demo") notFound();
  const method = t(("method:" + payment.method) as MessageKey);
  const answer = (approved: boolean, label: string, className: string) => (
    <form action={finishDemoPayment}>
      <input type="hidden" name="payment" value={id} />
      <input type="hidden" name="booking" value={payment.booking_id} />
      <input type="hidden" name="approved" value={String(approved)} />
      <button className={className}>{label}</button>
    </form>
  );
  return (
    <main className="auth-wrap">
      <section className="panel auth-card">
        <PageHeading eyebrow={t("demoPay.eyebrow")} title={t("demoPay.title", { method })} description={t("demoPay.intro")} />
        <p className="notice">{t("demoPay.notice")}</p>
        <Panel>
          <p className="text-sm">{t("demoPay.amount")}</p>
          <p className="text-3xl font-semibold">
            <bdi>{money(payment.amount_minor, payment.currency)}</bdi>
          </p>
          {payment.status === "Pending" ? (
            <div className="toolbar mt-5">
              {answer(true, t("demoPay.approve"), "primary-link")}
              {answer(false, t("demoPay.decline"), "secondary-link")}
            </div>
          ) : (
            <p className="muted mt-4">{t("demoPay.done")}</p>
          )}
        </Panel>
        <Link className="text-link mt-5" href={"/dashboard/bookings/" + payment.booking_id}>
          {t("demoPay.back")}
        </Link>
      </section>
    </main>
  );
}
