import { brand, featureOn } from "@/lib/brand";
import { PackageCheck, PackagePlus } from "lucide-react";
import { ActionForm, Panel } from "@/components/care-ui";
import { money } from "@/lib/utils";
import type { SectionProps } from "@/modules/care/screens/types";
import { OwnSuppliesNote, SuppliesEstimateField } from "./fields";

type Client = SectionProps["account"]["client"];
export type SupplyItem = {
  id: string;
  name: string;
  quantity: number;
  unit_price_minor: number;
  total_minor: number;
  status: "Pending" | "Approved" | "Questioned";
  agreed_in_person: boolean;
  question: string | null;
  above_guide: boolean;
  guide_max_minor: number | null;
};
type GuideRow = {
  id: string;
  name: string;
  min_minor: number;
  max_minor: number;
};
type Visit = {
  id: string;
  status: string;
  currency: string;
  accepted_at: string | null;
  provider_id: string | null;
  own_supplies?: boolean | null;
  supplies_note?: string | null;
  supplies_estimate_minor?: number | null;
};

const started = ["In Progress", "Completed"];
const before = [
  "Requested",
  "Pending Assignment",
  "Confirmed",
  "Reassignment Required",
];

/** The visit's items and what is still open, for the payment panel and this panel alike. */
export async function loadSupplies(client: Client, booking: string) {
  const { data } = await client.rpc("visit_supplies", { p_booking: booking });
  const items = (Array.isArray(data) ? data : []) as SupplyItem[];
  const total = items
    .filter((i) => i.status !== "Questioned")
    .reduce((sum, i) => sum + Number(i.total_minor), 0);
  return {
    items,
    total,
    pending: items.filter((i) => i.status === "Pending").length,
    questioned: items.filter((i) => i.status === "Questioned").length,
  };
}

function statusLabel(item: SupplyItem) {
  if (item.status === "Questioned") return "Questioned";
  if (item.status === "Pending") return "Waiting for approval";
  return item.agreed_in_person ? "Agreed in person" : "Approved";
}

/**
 * Supplies used in a visit (migration 056). A direct deal between the patient and the professional: before the
 * visit the patient says what they have and the professional may estimate; from the start of the visit the
 * professional lists what they used and the patient approves or questions each item. No commission is taken.
 */
export async function SuppliesPanel({
  visit,
  role,
  back,
  client,
  paid,
}: {
  visit: Visit;
  role: "patient" | "provider" | "admin";
  back: string;
  client: Client;
  /** The visit is paid, or the patient has said they paid: the list is locked. */
  paid: boolean;
}) {
  const estimate = visit.supplies_estimate_minor
    ? money(visit.supplies_estimate_minor, visit.currency)
    : null;

  // Switched off by the administrator: nothing new is asked or added; items already listed still
  // show so the bill can be approved and paid.
  const enabled = featureOn("supplies");
  if (before.includes(visit.status)) {
    if (!enabled) return null;
    if (role === "patient")
      return (
        <Panel
          id="supplies"
          title="Supplies"
          description="Dressings, gloves, diapers and other items the professional may use."
        >
          {estimate && (
            <p className="supplies-chip">
              <PackageCheck size={15} aria-hidden="true" />
              <span>
                Your professional expects supplies of about {estimate}.
              </span>
            </p>
          )}
          <ActionForm
            op="supplies-preference"
            fields={{ p_booking: visit.id }}
            back={back + "#supplies"}
            label="Save"
            variant="outline"
          >
            <label className="check-label">
              <input
                type="checkbox"
                name="p_own"
                defaultChecked={Boolean(visit.own_supplies)}
              />
              I have my own supplies
            </label>
            <label>
              What you have or need (optional)
              <input
                name="p_note"
                maxLength={300}
                defaultValue={visit.supplies_note ?? ""}
                placeholder="For example: dressing kit at home, need gloves"
              />
            </label>
          </ActionForm>
          <small className="muted">
            Anything the professional brings is listed after the visit starts.
            You approve it before paying, and it is paid to them directly.
          </small>
        </Panel>
      );
    if (
      role === "provider" &&
      ["Requested", "Confirmed"].includes(visit.status)
    )
      return (
        <Panel id="supplies" title="Supplies">
          <OwnSuppliesNote
            own={visit.own_supplies}
            note={visit.supplies_note}
          />
          {!visit.own_supplies && !visit.supplies_note && (
            <p className="muted">The patient has not mentioned supplies.</p>
          )}
          <ActionForm
            op="supplies-estimate"
            fields={{ p_booking: visit.id }}
            back={back + "#supplies"}
            label={estimate ? "Update estimate" : "Save estimate"}
            variant="outline"
          >
            <SuppliesEstimateField
              name="p_amount"
              initial={visit.supplies_estimate_minor}
            />
          </ActionForm>
        </Panel>
      );
    if (visit.own_supplies || visit.supplies_note || estimate)
      return (
        <Panel id="supplies" title="Supplies">
          <OwnSuppliesNote
            own={visit.own_supplies}
            note={visit.supplies_note}
          />
          {estimate && <p className="muted">Estimate: about {estimate}</p>}
        </Panel>
      );
    return null;
  }

  if (!started.includes(visit.status) || !visit.accepted_at) return null;
  const { items, total, pending, questioned } = await loadSupplies(
    client,
    visit.id,
  );
  const open = !paid;
  const canAdd = enabled && role === "provider" && open;
  if (!items.length && !canAdd) return null;
  const guide = canAdd
    ? (((await client.rpc("supply_guide")).data ?? []) as GuideRow[])
    : [];

  return (
    <Panel
      id="supplies"
      title="Items used"
      description={`Supplies are a direct deal between you and the professional. ${brand.name} takes no commission on them.`}
    >
      <OwnSuppliesNote own={visit.own_supplies} note={visit.supplies_note} />
      {items.length > 0 ? (
        <ul className="supply-list">
          {items.map((item) => (
            <li
              key={item.id}
              className={"supply-row is-" + item.status.toLowerCase()}
            >
              <div className="supply-main">
                <strong>
                  {item.name} <span className="muted">× {item.quantity}</span>
                </strong>
                <span className="supply-meta">
                  {money(item.unit_price_minor, visit.currency)} each ·{" "}
                  <span className="supply-status">{statusLabel(item)}</span>
                </span>
                {item.above_guide && item.guide_max_minor && (
                  <span className="supply-flag">
                    Above the usual price (usually up to{" "}
                    {money(item.guide_max_minor, visit.currency)})
                  </span>
                )}
                {item.question && (
                  <span className="supply-question">“{item.question}”</span>
                )}
              </div>
              <span className="supply-total">
                {money(item.total_minor, visit.currency)}
              </span>
              {open && role === "provider" && (
                <div className="supply-actions">
                  {item.status === "Pending" && (
                    <ActionForm
                      op="supply-agree"
                      fields={{ p_item: item.id }}
                      back={back + "#supplies"}
                      label="Agreed in person"
                      variant="outline"
                    />
                  )}
                  <ActionForm
                    op="supply-remove"
                    fields={{ p_item: item.id }}
                    back={back + "#supplies"}
                    label="Remove"
                    variant="outline"
                  />
                </div>
              )}
              {open && role === "patient" && item.status !== "Questioned" && (
                <details className="supply-actions">
                  <summary>Question this item</summary>
                  <ActionForm
                    op="supply-question"
                    fields={{ p_item: item.id }}
                    back={back + "#supplies"}
                    label="Send to professional"
                    variant="outline"
                  >
                    <label>
                      What is wrong?
                      <input
                        name="p_reason"
                        required
                        minLength={3}
                        maxLength={300}
                        placeholder="For example: only two were used"
                      />
                    </label>
                  </ActionForm>
                </details>
              )}
            </li>
          ))}
          <li className="supply-row supply-sum">
            <strong>Items total</strong>
            <span className="supply-total">{money(total, visit.currency)}</span>
          </li>
        </ul>
      ) : (
        <p className="muted">
          No items yet. Add anything you used from your own stock, so the
          patient can approve it before paying.
        </p>
      )}

      {open && role === "patient" && pending + questioned > 0 && (
        <div className="supply-approve">
          <p>
            {questioned > 0
              ? "You questioned an item. Approve it if it is now sorted, or ask your professional to remove it."
              : "Check these items. Paying also approves them."}
          </p>
          <ActionForm
            op="supplies-approve"
            fields={{ p_booking: visit.id }}
            back={back + "#pay"}
            label={
              questioned > 0
                ? "Approve all items"
                : `Approve items (${money(total, visit.currency)})`
            }
          />
        </div>
      )}

      {canAdd && (
        <details className="supply-add" open>
          <summary>
            <PackagePlus size={16} aria-hidden="true" /> Add an item
          </summary>
          <ActionForm
            op="supply-add"
            fields={{ p_booking: visit.id }}
            back={back + "#supplies"}
            label="Add item"
          >
            <label>
              Item
              <select name="p_guide" defaultValue="">
                <option value="">Other (type the name below)</option>
                {guide.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} · usually {money(g.min_minor, visit.currency)}–
                    {money(g.max_minor, visit.currency)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Name (if not in the list)
              <input name="p_name" maxLength={80} placeholder="Item name" />
            </label>
            <div className="supply-numbers">
              <label>
                Quantity
                <input
                  name="p_quantity"
                  type="number"
                  min={1}
                  max={50}
                  defaultValue={1}
                  inputMode="numeric"
                  required
                />
              </label>
              <label>
                Price each
                <span className="input-prefix">
                  <span aria-hidden="true">Rs</span>
                  <input
                    name="p_unit_price"
                    type="number"
                    min={1}
                    max={50000}
                    inputMode="numeric"
                    required
                  />
                </span>
              </label>
            </div>
            <label className="check-label">
              <input type="checkbox" name="p_in_person" />
              The patient agreed to this in person
            </label>
            <small className="muted">
              Supplies only. Medicines are not sold through {brand.name}.
            </small>
          </ActionForm>
        </details>
      )}
    </Panel>
  );
}
