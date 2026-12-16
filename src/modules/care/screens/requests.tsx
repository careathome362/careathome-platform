import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ActionForm, PageHeading, Panel } from "@/components/care-ui";
import { getI18n } from "@/i18n/server";
import { money } from "@/lib/utils";
import { requestTime } from "@/modules/home/when";
import { policyFrom } from "@/modules/requests/panels";
import { patientReasons } from "@/modules/requests/validation";
import type { Booking } from "../types";
import type { SectionProps } from "./types";

type OfferLite = { booking_id: string; status: string };
type HistoryLite = {
  reason_code: string | null;
  late: boolean;
  new_status: string;
  created_at: string;
};
type Reliability = {
  provider_id: string;
  public_name: string | null;
  strikes: number;
  paused_until: string | null;
  cancellations_90d: number;
};

/**
 * Administrators: open requests, deals, prices against standard, cancellations and professionals with
 * strikes or a pause. Nothing here needs approval; it is for stepping in when something looks wrong.
 */
export async function RequestsSection({ account }: SectionProps) {
  const { client, profile } = account;
  const { dateTime } = await getI18n(profile.role);
  const now = requestTime();
  const since30 = new Date(now - 30 * 86400000).toISOString();
  const [config, waiting, deals, offers, history, reliability, services] =
    await Promise.all([
      client.from("settings").select("*").single(),
      client
        .from("bookings")
        .select("*")
        .eq("status", "Requested")
        .is("provider_id", null)
        .order("starts_at"),
      client
        .from("bookings")
        .select("id,price_minor,standard_price_minor,accepted_at,currency")
        .gte("accepted_at", since30)
        .limit(1000),
      client
        .from("booking_offers")
        .select("booking_id,status")
        .eq("status", "Live")
        .limit(1000),
      client
        .from("booking_history")
        .select("reason_code,late,new_status,created_at")
        .gte("created_at", since30)
        .order("created_at", { ascending: false })
        .limit(1000),
      client.rpc("reliability_board", {}),
      client.from("services").select("id,name"),
    ]);
  const tz = config.data?.timezone ?? "Asia/Karachi";
  const currency = config.data?.currency ?? "PKR";
  const policy = policyFrom(config.data);
  const requests = ((waiting.data ?? []) as Booking[]).filter(
    (b) => b.open_until,
  );
  const openNow = requests.filter((b) => Date.parse(b.open_until!) > now);
  const noDeal = requests.filter((b) => Date.parse(b.open_until!) <= now);
  const liveOffers = (offers.data ?? []) as OfferLite[];
  const offerCount = (id: string) =>
    liveOffers.filter((o) => o.booking_id === id).length;
  const agreed = (
    (deals.data ?? []) as {
      price_minor: number;
      standard_price_minor: number | null;
      accepted_at: string;
    }[]
  ).filter((d) => d.standard_price_minor);
  const today = agreed.filter(
    (d) => Date.parse(d.accepted_at) > now - 86400000,
  );
  const ratio = agreed.length
    ? Math.round(
        (agreed.reduce(
          (sum, d) => sum + d.price_minor / d.standard_price_minor!,
          0,
        ) /
          agreed.length -
          1) *
          100,
      )
    : null;
  const cancelled = ((history.data ?? []) as HistoryLite[]).filter(
    (h) => h.reason_code,
  );
  const byPatient = cancelled.filter(
    (h) =>
      (patientReasons as readonly string[]).includes(h.reason_code!) &&
      h.new_status === "Cancelled",
  );
  const byProfessional = cancelled.filter((h) =>
    ["Requested", "Reassignment Required"].includes(h.new_status),
  );
  const people = (
    Array.isArray(reliability.data) ? reliability.data : []
  ) as Reliability[];
  const serviceName = (id: string) =>
    ((services.data ?? []) as { id: string; name: string }[]).find(
      (s) => s.id === id,
    )?.name ?? "Visit";
  const row = (b: Booking, ended: boolean) => (
    <tr key={b.id}>
      <td data-label="Visit">
        <Link className="text-link" href={"/dashboard/bookings/" + b.id}>
          {serviceName(b.service_id)} <ArrowUpRight size={13} />
        </Link>
        <small>{b.area}</small>
      </td>
      <td data-label="When">{dateTime(b.starts_at, tz)}</td>
      <td data-label="Price">
        <bdi>{money(b.patient_price_minor ?? b.price_minor, currency)}</bdi>
        <small>
          standard {money(b.standard_price_minor ?? b.price_minor, currency)}
        </small>
      </td>
      <td data-label="Offers">{offerCount(b.id)}</td>
      <td data-label="Window">
        {ended
          ? "Ended"
          : `${Math.max(0, Math.ceil((Date.parse(b.open_until!) - now) / 60000))} min left`}
      </td>
    </tr>
  );
  const table = (list: Booking[], ended: boolean) => (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Visit</th>
            <th>When</th>
            <th>Price</th>
            <th>Offers</th>
            <th>Window</th>
          </tr>
        </thead>
        <tbody>{list.map((b) => row(b, ended))}</tbody>
      </table>
    </div>
  );
  return (
    <>
      <PageHeading
        title="Live requests"
        description="Open requests, deals and cancellations. Nothing here needs approval: step in only when something looks wrong."
      />
      <Panel className="mb-5">
        <div className="mini-stats">
          <div>
            <span>Open now</span>
            <strong>{openNow.length}</strong>
          </div>
          <div>
            <span>No deal yet</span>
            <strong>{noDeal.length}</strong>
          </div>
          <div>
            <span>Deals, last 24 hours</span>
            <strong>{today.length}</strong>
          </div>
          <div>
            <span>Agreed vs standard, 30 days</span>
            <strong>
              {ratio === null ? "—" : (ratio > 0 ? "+" : "") + ratio + "%"}
            </strong>
          </div>
          <div>
            <span>Patient cancellations, 30 days</span>
            <strong>
              {byPatient.length}
              <small> · {byPatient.filter((h) => h.late).length} late</small>
            </strong>
          </div>
          <div>
            <span>Professional cancellations, 30 days</span>
            <strong>
              {byProfessional.length}
              <small>
                {" "}
                · {byProfessional.filter((h) => h.late).length} late
              </small>
            </strong>
          </div>
        </div>
      </Panel>
      <Panel title="Open now" className="mb-5">
        {openNow.length ? (
          table(openNow, false)
        ) : (
          <p className="muted">No open requests right now.</p>
        )}
      </Panel>
      {noDeal.length > 0 && (
        <Panel
          title="No deal yet"
          description="The window ended without a chosen offer; the patient can post again or ask the care team."
          className="mb-5"
        >
          {table(noDeal, true)}
        </Panel>
      )}
      <Panel
        title="Reliability"
        description={`${policy.strikeLimit} late cancellations (under ${policy.strikeHours} hours) in ${policy.strikeDays} days pause new requests for ${policy.pauseDays} days. "Unsafe location" never counts.`}
        className="mb-5"
      >
        {people.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Professional</th>
                  <th>Late cancellations, {policy.strikeDays} days</th>
                  <th>Paused until</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.provider_id}>
                    <td data-label="Professional">
                      {p.public_name ?? "Professional"}
                      <small>
                        {p.cancellations_90d} cancellations in 90 days
                      </small>
                    </td>
                    <td data-label="Late cancellations">{p.strikes}</td>
                    <td data-label="Paused until">
                      {p.paused_until
                        ? dateTime(p.paused_until, tz)
                        : "Not paused"}
                    </td>
                    <td data-label="Action">
                      {p.paused_until ? (
                        <details>
                          <summary>Lift pause</summary>
                          <ActionForm
                            op="lift-pause"
                            fields={{ p_provider: p.provider_id }}
                            back="/dashboard/requests"
                            label="Lift pause"
                            variant="outline"
                          >
                            <label>
                              Reason (recorded in the audit log)
                              <input
                                name="p_reason"
                                minLength={3}
                                maxLength={300}
                                required
                              />
                            </label>
                          </ActionForm>
                        </details>
                      ) : (
                        <small className="muted">Nothing to do</small>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">
            No professional has late cancellations or a pause.
          </p>
        )}
      </Panel>
      <Panel title="Request and cancellation policy">
        <p className="muted">
          Requests stay open {policy.windowMinutes} minutes and need{" "}
          {policy.noticeMinutes / 60} hours&apos; notice. Prices{" "}
          {policy.bandMin}–{policy.bandMax}% of the standard price. Patients
          cancel free until {policy.freeHours} hours before; later,{" "}
          {policy.feePercent}% of an online payment goes to the professional.
        </p>
        <Link className="text-link" href="/dashboard/settings#request-policy">
          Change the policy in Settings <ArrowUpRight size={14} />
        </Link>
      </Panel>
    </>
  );
}
