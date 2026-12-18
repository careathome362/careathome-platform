import { brand } from "@/lib/brand";
import Link from "next/link";
import {
  PageHeading,
  Panel,
  Empty,
  ActionForm,
  Badge,
} from "@/components/care-ui";
import { money } from "@/lib/utils";
import { dateTime } from "@/lib/format";
import type { SectionProps } from "./types";
import { OwnerAccountCard, type OwnerAccount } from "./commission";

type Payment = {
  id: string;
  provider_id: string;
  professional: string;
  amount_minor: number;
  method: string;
  account: string;
  reference: string;
  status: string;
  note: string | null;
  created_at: string;
  decided_at: string | null;
  visits: number;
  has_proof: boolean;
};
type Board = {
  provider_id: string;
  professional: string;
  unpaid_count: number;
  unpaid_minor: number;
  waiting_minor: number;
  oldest_due: string | null;
  paused: boolean;
};
type Unconfirmed = {
  booking_id: string;
  patient: string;
  professional: string | null;
  amount_minor: number;
  method: string | null;
  reference: string | null;
  patient_paid_at: string;
};

type SupplyVisit = {
  booking_id: string;
  starts_at: string;
  professional: string;
  provider_id: string;
  patient_first_name: string;
  visit_minor: number;
  supplies_minor: number;
  items: number;
  above_guide: number;
  questioned: number;
  heavy: boolean;
  paid: boolean;
};
type GuideRow = {
  id: string;
  name: string;
  min_minor: number;
  max_minor: number;
  active: boolean;
};

function GuideFields({ g }: { g?: GuideRow }) {
  return (
    <div className="guide-fields">
      {g && <input type="hidden" name="p_id" value={g.id} />}
      <label>
        Item
        <input name="p_name" required maxLength={80} defaultValue={g?.name} />
      </label>
      <label>
        Usual from (Rs)
        <input
          name="p_min"
          type="number"
          min={1}
          max={50000}
          required
          defaultValue={g ? g.min_minor / 100 : undefined}
        />
      </label>
      <label>
        Up to (Rs)
        <input
          name="p_max"
          type="number"
          min={1}
          max={50000}
          required
          defaultValue={g ? g.max_minor / 100 : undefined}
        />
      </label>
      <label className="check-label">
        <input
          type="checkbox"
          name="p_active"
          defaultChecked={g ? g.active : true}
        />
        In the list
      </label>
    </div>
  );
}

const tabs = [
  ["check", "To check"],
  ["board", "Who owes"],
  ["supplies", "Supplies"],
  ["accounts", "Our accounts"],
  ["history", "History"],
] as const;

function AccountFields({ a }: { a?: OwnerAccount }) {
  return (
    <>
      {a && <input type="hidden" name="p_id" value={a.id} />}
      {!a && <input type="hidden" name="p_id" value="" />}
      <label>
        Type
        <select name="p_kind" defaultValue={a?.kind ?? "Easypaisa"} required>
          <option>Easypaisa</option>
          <option>JazzCash</option>
          <option>Bank account</option>
        </select>
      </label>
      <label>
        Account title
        <input
          name="p_title"
          required
          minLength={2}
          maxLength={100}
          defaultValue={a?.account_title}
        />
      </label>
      <label>
        Account or mobile number
        <input
          name="p_number"
          required
          minLength={6}
          maxLength={40}
          defaultValue={a?.account_number}
          placeholder="03XXXXXXXXX"
        />
      </label>
      <label>
        Bank name (bank accounts only)
        <input name="p_bank" maxLength={80} defaultValue={a?.bank_name ?? ""} />
      </label>
      <label>
        IBAN (bank accounts only)
        <input
          name="p_iban"
          maxLength={40}
          defaultValue={a?.iban ?? ""}
          placeholder="PK36MEZN0001234567890123"
        />
      </label>
      <label className="check-label">
        <input
          type="checkbox"
          name="p_active"
          defaultChecked={a ? a.active : true}
        />
        Show to professionals
      </label>
    </>
  );
}

/** Administrators: check commission payments, see who owes, manage CareAtHome's accounts. */
export async function CollectionsSection({ account, query }: SectionProps) {
  const { client } = account;
  const tab = tabs.some(([k]) => k === query.tab)
    ? (query.tab as string)
    : "check";
  const back = "/dashboard/collections";
  const [{ data: config }, pending, board, owners, unconfirmed, history] =
    await Promise.all([
      client
        .from("settings")
        .select("timezone,currency,commission_pause_after")
        .single(),
      client.rpc("commission_payments", { p_status: "Pending" }),
      client.rpc("commission_board", {}),
      client.rpc("owner_accounts", {}),
      client.rpc("unconfirmed_payments", {}),
      tab === "history"
        ? client.rpc("commission_payments", {})
        : Promise.resolve({ data: [] }),
    ]);
  const [suppliesBoard, guideRows] =
    tab === "supplies"
      ? await Promise.all([
          client.rpc("supplies_board", {}),
          client.rpc("supply_guide", {}),
        ])
      : [{ data: [] }, { data: [] }];
  const supplyVisits = (
    Array.isArray(suppliesBoard.data) ? suppliesBoard.data : []
  ) as SupplyVisit[];
  const guide = (
    Array.isArray(guideRows.data) ? guideRows.data : []
  ) as GuideRow[];
  const tz = config?.timezone ?? "Asia/Karachi";
  const currency = config?.currency ?? "PKR";
  const waiting = (
    Array.isArray(pending.data) ? pending.data : []
  ) as Payment[];
  const owes = (Array.isArray(board.data) ? board.data : []) as Board[];
  const accounts = (
    Array.isArray(owners.data) ? owners.data : []
  ) as OwnerAccount[];
  const claims = (
    Array.isArray(unconfirmed.data) ? unconfirmed.data : []
  ) as Unconfirmed[];
  const past = (Array.isArray(history.data) ? history.data : []) as Payment[];
  const totalOwed = owes.reduce((n, b) => n + Number(b.unpaid_minor), 0);
  const paused = owes.filter((b) => b.paused).length;
  const toCheck = waiting.reduce((n, p) => n + p.amount_minor, 0);
  return (
    <>
      <PageHeading
        title="Collections"
        description={`Professionals are paid directly by patients and send ${brand.name} its commission. Check each payment against your account before approving.`}
      />
      <div className="collections-stats">
        <div>
          <span>To check</span>
          <strong>{money(toCheck, currency)}</strong>
          <small>
            {waiting.length} payment{waiting.length === 1 ? "" : "s"}
          </small>
        </div>
        <div>
          <span>Unpaid commission</span>
          <strong>{money(totalOwed, currency)}</strong>
          <small>
            {owes.filter((b) => b.unpaid_count > 0).length} professionals
          </small>
        </div>
        <div className={paused ? "is-warn" : ""}>
          <span>Paused</span>
          <strong>{paused}</strong>
          <small>at {config?.commission_pause_after ?? 3} unpaid visits</small>
        </div>
      </div>
      <nav className="visit-tabs" aria-label="Collections views">
        {tabs.map(([k, label]) => (
          <Link
            key={k}
            href={`${back}?tab=${k}`}
            aria-current={tab === k ? "page" : undefined}
            className={tab === k ? "is-active" : ""}
          >
            {label}
            {k === "check" && waiting.length > 0 && (
              <small>{waiting.length}</small>
            )}
          </Link>
        ))}
      </nav>

      {tab === "check" && (
        <>
          <Panel title="Commission payments to check">
            {waiting.length ? (
              <ul className="stack">
                {waiting.map((p) => (
                  <li key={p.id} className="check-card">
                    <div className="check-card-main">
                      <div className="security-row">
                        <strong>{p.professional}</strong>
                        <strong>{money(p.amount_minor, currency)}</strong>
                      </div>
                      <p className="muted text-xs">
                        {dateTime(p.created_at, tz)} · {p.visits} visit
                        {p.visits === 1 ? "" : "s"} · {p.account}
                      </p>
                      <p className="text-sm">
                        Transaction ID <code>{p.reference}</code>
                      </p>
                      <div className="check-actions">
                        <ActionForm
                          op="commission-decide"
                          fields={{
                            p_payment: p.id,
                            p_approve: "true",
                            p_note: "",
                          }}
                          back={back}
                          label="Approve"
                        />
                        <ActionForm
                          op="commission-decide"
                          fields={{ p_payment: p.id, p_approve: "false" }}
                          back={back}
                          label="Reject"
                          variant="outline"
                        >
                          <label>
                            Reason (sent to the professional)
                            <input
                              name="p_note"
                              required
                              minLength={3}
                              maxLength={300}
                              placeholder="No payment with this ID in our account"
                            />
                          </label>
                        </ActionForm>
                      </div>
                    </div>
                    {p.has_proof ? (
                      <a
                        href={`/api/commission-proofs/${p.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="check-proof"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`/api/commission-proofs/${p.id}`}
                          alt={`Payment screenshot from ${p.professional}`}
                        />
                      </a>
                    ) : (
                      <p className="notice">No screenshot</p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty
                title="Nothing to check"
                description="New commission payments appear here."
              />
            )}
          </Panel>
          {claims.length > 0 && (
            <Panel
              title="Paid by the patient, not yet confirmed by the professional"
              description="Follow up with the professional if a payment stays here for long."
            >
              <ul className="stack">
                {claims.map((c) => (
                  <li key={c.booking_id} className="security-item">
                    <div className="security-row">
                      <Link
                        className="text-link"
                        href={`/dashboard/bookings/${c.booking_id}`}
                      >
                        {c.patient} → {c.professional ?? "—"}
                      </Link>
                      <strong>{money(c.amount_minor, currency)}</strong>
                    </div>
                    <p className="muted text-xs">
                      {c.method}
                      {c.reference ? ` · ID ${c.reference}` : ""} · marked{" "}
                      {dateTime(c.patient_paid_at, tz)}
                    </p>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </>
      )}

      {tab === "board" && (
        <Panel title="Who owes commission">
          {owes.length ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Professional</th>
                    <th>Unpaid visits</th>
                    <th>Unpaid</th>
                    <th>Waiting for check</th>
                    <th>Oldest</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {owes.map((b) => (
                    <tr key={b.provider_id}>
                      <td>
                        <Link
                          className="text-link"
                          href={`/dashboard/providers/${b.provider_id}`}
                        >
                          {b.professional}
                        </Link>
                      </td>
                      <td>{b.unpaid_count}</td>
                      <td>{money(Number(b.unpaid_minor), currency)}</td>
                      <td>{money(Number(b.waiting_minor), currency)}</td>
                      <td>{b.oldest_due ? dateTime(b.oldest_due, tz) : "—"}</td>
                      <td>
                        <Badge status={b.paused ? "Paused" : "Active"} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              title="No commission is owed"
              description="Every professional is paid up."
              kind="money"
            />
          )}
          <details className="mt-4">
            <summary className="text-link">Pause rule</summary>
            <ActionForm op="commission-pause" back={back} label="Save rule">
              <label>
                Pause a professional at this many unpaid visits
                <input
                  name="p_after"
                  type="number"
                  min={1}
                  max={20}
                  required
                  defaultValue={config?.commission_pause_after ?? 3}
                />
              </label>
            </ActionForm>
          </details>
        </Panel>
      )}

      {tab === "supplies" && (
        <>
          <Panel
            title="Supplies in visits"
            description="Supplies are paid to professionals directly, with no commission. Flagged visits have items above the usual price, items the patient questioned, or items costing more than the visit, which can be a way to avoid commission."
          >
            {supplyVisits.length ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Visit</th>
                      <th>Professional</th>
                      <th>Visit price</th>
                      <th>Items</th>
                      <th>Flags</th>
                    </tr>
                  </thead>
                  <tbody>
                    {supplyVisits.map((v) => {
                      const flags = [
                        v.heavy ? "Items more than visit" : null,
                        v.above_guide
                          ? `${v.above_guide} above usual price`
                          : null,
                        v.questioned ? `${v.questioned} questioned` : null,
                      ].filter(Boolean);
                      return (
                        <tr
                          key={v.booking_id}
                          className={flags.length ? "is-flagged" : undefined}
                        >
                          <td>
                            <Link
                              className="text-link"
                              href={`/dashboard/bookings/${v.booking_id}#supplies`}
                            >
                              {dateTime(v.starts_at, tz)}
                            </Link>
                            <br />
                            <small className="muted">
                              {v.patient_first_name}
                              {v.paid ? " · paid" : ""}
                            </small>
                          </td>
                          <td>
                            <Link
                              className="text-link"
                              href={`/dashboard/providers/${v.provider_id}`}
                            >
                              {v.professional}
                            </Link>
                          </td>
                          <td>{money(v.visit_minor, currency)}</td>
                          <td>
                            {money(v.supplies_minor, currency)}{" "}
                            <small className="muted">({v.items})</small>
                          </td>
                          <td>
                            {flags.length ? (
                              <span className="supply-flag">
                                {flags.join(" · ")}
                              </span>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty
                title="No supplies listed yet"
                description="Items professionals add to visits appear here."
                kind="money"
              />
            )}
          </Panel>
          <Panel
            title="Price guide"
            description="Professionals pick from this list, and patients see a warning when an item costs more than the usual price."
          >
            <ul className="guide-list">
              {guide.map((g) => (
                <li key={g.id}>
                  <div className="security-row">
                    <strong>
                      {g.name}
                      {!g.active && <span className="muted"> · hidden</span>}
                    </strong>
                    <span>
                      {money(g.min_minor, currency)} –{" "}
                      {money(g.max_minor, currency)}
                    </span>
                  </div>
                  <details>
                    <summary className="text-link">Edit</summary>
                    <ActionForm
                      op="supply-guide"
                      back={back + "?tab=supplies"}
                      label="Save item"
                    >
                      <GuideFields g={g} />
                    </ActionForm>
                  </details>
                </li>
              ))}
            </ul>
            <details className="mt-4">
              <summary className="text-link">Add an item</summary>
              <ActionForm
                op="supply-guide"
                back={back + "?tab=supplies"}
                label="Add item"
              >
                <GuideFields />
              </ActionForm>
            </details>
          </Panel>
        </>
      )}

      {tab === "accounts" && (
        <>
          <Panel
            title={brand.name + "'s accounts"}
            description="Professionals see the accounts marked “Show to professionals”, and are notified whenever they change. Changes need your password and an email code."
          >
            {accounts.length ? (
              <div className="owner-accounts">
                {accounts.map((a) => (
                  <div key={a.id}>
                    <OwnerAccountCard a={a} />
                    <details className="mt-2">
                      <summary className="text-link">Edit</summary>
                      <ActionForm
                        op="owner-account"
                        back={back + "?tab=accounts"}
                        label="Save account"
                      >
                        <AccountFields a={a} />
                      </ActionForm>
                    </details>
                  </div>
                ))}
              </div>
            ) : (
              <Empty
                title="No accounts yet"
                description="Add the Easypaisa, JazzCash or bank account where professionals should send commission."
              />
            )}
          </Panel>
          <Panel title="Add an account">
            <ActionForm
              op="owner-account"
              back={back + "?tab=accounts"}
              label="Add account"
            >
              <AccountFields />
            </ActionForm>
          </Panel>
        </>
      )}

      {tab === "history" && (
        <Panel title="All commission payments">
          {past.length ? (
            <ul className="stack">
              {past.map((p) => (
                <li key={p.id} className="security-item">
                  <div className="security-row">
                    <strong>
                      {p.professional} ·{" "}
                      {p.method === "Waived"
                        ? "Waived"
                        : money(p.amount_minor, currency)}
                    </strong>
                    <Badge
                      status={p.status}
                      label={
                        p.status === "Pending" ? "Waiting for check" : undefined
                      }
                    />
                  </div>
                  <p className="muted text-xs">
                    {dateTime(p.created_at, tz)} · {p.visits} visit
                    {p.visits === 1 ? "" : "s"}
                    {p.method !== "Waived" && (
                      <>
                        {" "}
                        · {p.account} · ID {p.reference}
                      </>
                    )}
                  </p>
                  {p.note && <p className="text-sm">{p.note}</p>}
                </li>
              ))}
            </ul>
          ) : (
            <Empty
              title="No commission payments yet"
              description="Payments professionals send appear here."
              kind="money"
            />
          )}
        </Panel>
      )}
    </>
  );
}
