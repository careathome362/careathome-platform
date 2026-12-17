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
import { SelectAll } from "@/components/select-all";
import { SubmitButton } from "@/components/submit-button";
import { bulkSupportStatus } from "@/modules/admin/actions";
import type { MessageKey } from "@/i18n/messages/en";
import type { SectionProps } from "./types";

export async function SupportSection({ account, query }: SectionProps) {
  const { client, profile } = account;
  const { t, rich, dateTime } = await getI18n();
  const admin = profile.role === "admin";
  const { data: config } = await client.from("settings").select("*").single();
  const tz = config?.timezone ?? "Asia/Karachi";

  const { data: concernRows } =
    profile.role === "admin"
      ? { data: [] }
      : await client
          .from("concern_reports")
          .select("id,category,status,outcome,created_at")
          .eq("reporter", profile.id)
          .order("created_at", { ascending: false });
  const myReports = (concernRows ?? []) as {
    id: string;
    category: string;
    status: string;
    outcome: string | null;
    created_at: string;
  }[];
  const [s, r, b] = await Promise.all([
    client
      .from("support_requests")
      .select("*")
      .order("created_at", { ascending: false }),
    client.from("support_replies").select("*").order("created_at"),
    client
      .from("bookings")
      .select("id,starts_at")
      .order("starts_at", { ascending: false }),
  ]);
  const tickets = (s.data ?? []).filter(
    (x) => !admin || !query.status || x.status === query.status,
  );
  return (
    <>
      <PageHeading
        title={t("support.title")}
        description={t("support.intro")}
      />
      {admin && (
        <div className="filter-row">
          {["", "Open", "In review", "Resolved"].map((v) => (
            <Link
              key={v}
              aria-current={(query.status ?? "") === v}
              href={
                "/dashboard/support" +
                (v ? "?status=" + encodeURIComponent(v) : "")
              }
            >
              {v || "All"}{" "}
              <small>
                ({(s.data ?? []).filter((x) => !v || x.status === v).length})
              </small>
            </Link>
          ))}
        </div>
      )}
      {admin && tickets.length > 0 && (
        <form id="bulk-support" action={bulkSupportStatus} className="bulk-bar">
          <SelectAll form="bulk-support" label="Select all shown" />
          <label>
            Set status
            <select name="status" defaultValue="Resolved">
              {["Open", "In review", "Resolved"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <SubmitButton variant="outline">Apply to selected</SubmitButton>
        </form>
      )}
      <div className="detail-grid">
        <div className="stack">
          {tickets.length ? (
            tickets.map((ticket) => (
              <Panel key={ticket.id}>
                <div className="panel-heading">
                  <div className="bulk-title">
                    {admin && (
                      <input
                        type="checkbox"
                        name="ids"
                        value={ticket.id}
                        form="bulk-support"
                        aria-label={"Select " + ticket.subject}
                        className="bulk-check"
                      />
                    )}
                    <h2>{ticket.subject}</h2>
                  </div>
                  <Badge status={ticket.status} />
                </div>
                <p className="text-sm whitespace-pre-wrap">{ticket.message}</p>
                <small>{dateTime(ticket.created_at, tz)}</small>
                {ticket.booking_id && (
                  <Link
                    className="text-link mt-3"
                    href={"/dashboard/bookings/" + ticket.booking_id}
                  >
                    {t("reviews.related")} <ArrowUpRight size={14} />
                  </Link>
                )}
                {r.data
                  ?.filter((x) => x.request_id === ticket.id)
                  .map((x) => (
                    <div className="notice" key={x.id}>
                      <strong>{x.author_name}</strong>
                      <p className="whitespace-pre-wrap">{x.body}</p>
                      <small>{dateTime(x.created_at, tz)}</small>
                    </div>
                  ))}
                <details className="mt-5">
                  <summary>{t("support.reply")}</summary>
                  <ActionForm
                    op="reply"
                    fields={{
                      p_request: ticket.id,
                      ...(!admin ? { p_status: ticket.status } : {}),
                    }}
                    label={t("support.sendReply")}
                  >
                    <label>
                      {t("support.response")}
                      <textarea
                        name="p_body"
                        minLength={3}
                        maxLength={5000}
                        required
                      />
                    </label>
                    {admin && (
                      <label>
                        Status
                        <select name="p_status" defaultValue={ticket.status}>
                          {["Open", "In review", "Resolved"].map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                      </label>
                    )}
                  </ActionForm>
                </details>
              </Panel>
            ))
          ) : (
            <Panel>
              <Empty
                kind="support"
                title={t("support.emptyTitle")}
                description={t("support.emptyText")}
              />
            </Panel>
          )}
        </div>
        {myReports.length > 0 && (
          <Panel
            title={t("support.reports")}
            description={t("support.reportsText")}
          >
            {myReports.map((x) => (
              <div key={x.id} className="activity-item">
                <i />
                <div>
                  <strong>{t(("cat:" + x.category) as MessageKey)}</strong>{" "}
                  <Badge status={x.status} />
                  {x.outcome && (
                    <p dir="auto" className="concern-text">
                      {x.outcome}
                    </p>
                  )}
                  <small>{dateTime(x.created_at, tz)}</small>
                </div>
              </div>
            ))}
          </Panel>
        )}
        <Panel title={t("support.start")}>
          <p className="muted text-xs mb-4">
            {rich("support.quick", {
              link: (
                <Link className="text-link" href="/help">
                  {t("privacy.helpLink")}
                </Link>
              ),
            })}
          </p>
          <ActionForm op="support" label={t("support.send")}>
            <label>
              {t("reviews.related")}
              <select name="p_booking" defaultValue={query.booking ?? ""}>
                <option value="">{t("support.general")}</option>
                {b.data?.map((b) => (
                  <option key={b.id} value={b.id}>
                    {dateTime(b.starts_at, tz)} · {b.id.slice(0, 8)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("support.subject")}
              <input name="p_subject" minLength={3} maxLength={150} required />
            </label>
            <label>
              {t("support.how")}
              <textarea
                name="p_message"
                rows={5}
                minLength={5}
                maxLength={5000}
                required
              />
            </label>
            <small>{t("support.notEmergency")}</small>
          </ActionForm>
        </Panel>
      </div>
    </>
  );
}
