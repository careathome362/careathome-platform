import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import {
  PageHeading,
  Panel,
  Empty,
  Badge,
  ActionForm,
} from "@/components/care-ui";
import { getI18n } from "@/i18n/server";
import type { MessageKey } from "@/i18n/messages/en";
import { money } from "@/lib/utils";
import type { SectionProps } from "./types";
import { gatewayColumns } from "@/modules/payments/panel";

/** Every visit payment and its receipt (patients see their own; administrators see all and can refund). */
export async function PaymentsSection({ account }: SectionProps) {
  const { client, profile } = account;
  const { t, status, dateTime } = await getI18n();
  const admin = profile.role === "admin";
  const { data: config } = await client.from("settings").select("*").single();
  const tz = config?.timezone ?? "Asia/Karachi";
  const [{ data: online, error: onlineError }, { data }] = await Promise.all([
    client
      .from("gateway_payments")
      .select(gatewayColumns)
      .order("created_at", { ascending: false }),
    client
      .from("payments")
      .select("*")
      .order("created_at", { ascending: false }),
  ]);
  return (
    <>
      <PageHeading title={t("pay.title")} description={t("pay.intro")} />
      <Panel title={t("pay.records")}>
        {data?.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{t("pay.receiptNo")}</th>
                  <th>{t("pay.amount")}</th>
                  <th>{t("pay.status")}</th>
                  <th>{t("pay.visit")}</th>
                  {admin && <th>{t("pay.action")}</th>}
                </tr>
              </thead>
              <tbody>
                {data.map((p) => (
                  <tr key={p.id}>
                    <td data-label={t("pay.receiptNo")}>
                      <bdi>{p.receipt_number ?? "—"}</bdi>
                      <small>{dateTime(p.paid_at ?? p.created_at, tz)}</small>
                    </td>
                    <td data-label={t("pay.amount")}>
                      <bdi>{money(p.amount_minor, p.currency)}</bdi>
                      <small>
                        {t(("method:" + p.method) as MessageKey)}
                        {p.environment === "demo" ||
                        p.method === "Local simulation"
                          ? " · " + t("pay.demoTag")
                          : ""}
                      </small>
                    </td>
                    <td data-label={t("pay.status")}>
                      <Badge status={p.status} label={status(p.status)} />
                      {p.refund_note && admin && <small>{p.refund_note}</small>}
                    </td>
                    <td data-label={t("pay.visit")}>
                      <Link
                        className="text-link"
                        href={"/dashboard/bookings/" + p.booking_id}
                      >
                        {t("card.view")} <ArrowUpRight size={14} />
                      </Link>
                      {p.receipt_number && (
                        <a
                          href={"/api/payments/" + p.id + "/receipt"}
                          className="text-link mt-2"
                        >
                          {t("pay.receipt")}
                        </a>
                      )}
                    </td>
                    {admin && (
                      <td data-label={t("pay.action")}>
                        {p.status === "Paid" &&
                          (p.method === "Card" &&
                          ["sandbox", "live"].includes(p.environment) ? (
                            <small>{t("pay.refundInSafepay")}</small>
                          ) : (
                            <ActionForm
                              op="refund"
                              fields={{ p_payment: p.id }}
                              label={t("pay.refund")}
                              variant="outline"
                            >
                              <label>
                                {t("pay.refundReason")}
                                <input
                                  name="p_note"
                                  minLength={3}
                                  maxLength={500}
                                  required
                                />
                              </label>
                            </ActionForm>
                          ))}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            kind="money"
            title={t("pay.emptyTitle")}
            description={t("pay.emptyText")}
            href="/dashboard/bookings"
            label={t("common.viewVisits")}
          />
        )}
      </Panel>
      {(onlineError || !!online?.length) && (
        <Panel title={t("pay.online")}>
          {onlineError ? (
            <p role="alert">{t("pay.loadError")}</p>
          ) : (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{t("pay.reference")}</th>
                    <th>{t("pay.amount")}</th>
                    <th>{t("pay.status")}</th>
                    <th>{t("pay.visit")}</th>
                  </tr>
                </thead>
                <tbody>
                  {online?.map((p) => (
                    <tr key={p.id}>
                      <td data-label={t("pay.reference")}>
                        {p.id.slice(0, 8)}
                        <small>
                          {p.environment === "sandbox"
                            ? t("pay.sandbox")
                            : "Safepay"}
                        </small>
                      </td>
                      <td data-label={t("pay.amount")}>
                        <bdi>{money(p.amount_minor, p.currency)}</bdi>
                        {p.refunded_minor > 0 && (
                          <small>
                            {t("pay.refunded", {
                              amount: money(p.refunded_minor, p.currency),
                            })}
                          </small>
                        )}
                      </td>
                      <td data-label={t("pay.status")}>{status(p.status)}</td>
                      <td data-label={t("pay.visit")}>
                        <Link
                          className="text-link"
                          href={"/dashboard/bookings/" + p.booking_id}
                        >
                          {t("card.view")}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="muted mt-3">{t("pay.refundRule")}</p>
        </Panel>
      )}
    </>
  );
}
