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
import { money } from "@/lib/utils";
import type { SectionProps } from "./types";
import { gatewayColumns } from "@/modules/payments/panel";

export async function PaymentsSection({ account }: SectionProps) {
  const { client, profile } = account;
  const { t, status, dateTime } = await getI18n(profile.role);
  const admin = profile.role === "admin";
  const { data: config } = await client.from("settings").select("*").single();
  const tz = config?.timezone ?? "Asia/Karachi";
  const { data: online, error: onlineError } = await client
    .from("gateway_payments")
    .select(gatewayColumns)
    .order("created_at", { ascending: false });

  const { data } = await client
    .from("payments")
    .select("*")
    .order("created_at", { ascending: false });
  return (
    <>
      <PageHeading
        title={t("pay.title")}
        description={t("pay.intro")}
      />
      <Panel title={t("pay.online")}>
        {onlineError ? (
          <p role="alert">
            {t("pay.loadError")}
          </p>
        ) : online?.length ? (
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
                {online.map((p) => (
                  <tr key={p.id}>
                    <td>
                      {p.id.slice(0, 8)}
                      <small>
                        {p.environment === "sandbox"
                          ? t("pay.sandbox")
                          : "Safepay"}
                      </small>
                    </td>
                    <td>
                      {money(p.amount_minor, p.currency)}
                      {p.refunded_minor > 0 && (
                        <small>
                                                    {t("pay.refunded", { amount: money(p.refunded_minor, p.currency) })}
                        </small>
                      )}
                    </td>
                                        <td>{status(p.status)}</td>
                    <td>
                      <Link
                        className="text-link"
                        href={"/dashboard/bookings/" + p.booking_id}
                      >
                        View visit
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>
            {t("pay.noOnline")}
          </p>
        )}
        <p className="muted mt-3">
          {t("pay.refundRule")}
        </p>
      </Panel>
      <p className="notice">
        {t("pay.demoText")}
      </p>
      <Panel title={t("pay.demoTitle")}>
        {data?.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{t("pay.reference")}</th>
                  <th>{t("pay.amount")}</th>
                  <th>{t("pay.status")}</th>
                  <th>{t("pay.visit")}</th>
                  {admin && <th>Action</th>}
                </tr>
              </thead>
              <tbody>
                {data.map((p) => (
                  <tr key={p.id}>
                    <td>
                      {p.reference.slice(0, 16)}
                      <small>{dateTime(p.created_at, tz)}</small>
                    </td>
                    <td>
                      {money(p.amount_minor, p.currency)}
                      <small>{p.method}</small>
                    </td>
                    <td>
                      <Badge status={p.status} />
                    </td>
                    <td>
                      <Link
                        className="text-link"
                        href={"/dashboard/bookings/" + p.booking_id}
                      >
                        {t("card.view")} <ArrowUpRight size={14} />
                      </Link>
                      <a
                        href={"/api/payments/" + p.id + "/receipt"}
                        className="text-link mt-2"
                      >
                        {t("pay.receipt")}
                      </a>
                    </td>
                    {admin && (
                      <td>
                        {p.status === "Paid" && (
                          <ActionForm
                            op="refund"
                            fields={{ p_payment: p.id }}
                            label={t("pay.simRefund")}
                            variant="outline"
                          />
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title={t("pay.emptyTitle")}
            description={t("pay.emptyText")}
            href="/dashboard/bookings"
            label={t("common.viewVisits")}
          />
        )}
      </Panel>
    </>
  );
}
