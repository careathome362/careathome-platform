import { PackageCheck } from "lucide-react";
import { money } from "@/lib/utils";

/** The professional's optional supplies estimate, in whole rupees (offer and accept forms). */
export function SuppliesEstimateField({
  name = "p_supplies",
  initial,
}: {
  name?: string;
  initial?: number | null;
}) {
  return (
    <label className="supplies-estimate">
      <span>Supplies you may bring (optional)</span>
      <span className="input-prefix">
        <span aria-hidden="true">Rs</span>
        <input
          name={name}
          type="number"
          min={0}
          max={50000}
          step={10}
          inputMode="numeric"
          placeholder="0"
          defaultValue={initial ? Math.round(initial / 100) : undefined}
          aria-describedby={name + "-hint"}
        />
      </span>
      <small id={name + "-hint"} className="muted">
        A rough guide for the patient. Items are paid to you directly, with no
        commission, after the patient approves them.
      </small>
    </label>
  );
}

/** What the patient said about supplies, for professionals deciding on a request. */
export function OwnSuppliesNote({
  own,
  note,
}: {
  own?: boolean | null;
  note?: string | null;
}) {
  if (!own && !note) return null;
  return (
    <p className="supplies-chip">
      <PackageCheck size={15} aria-hidden="true" />
      <span>
        {own ? "Patient has their own supplies" : "About supplies"}
        {note ? <>: {note}</> : null}
      </span>
    </p>
  );
}

/** "Supplies about Rs X" on an offer or a visit. */
export function SuppliesEstimate({
  amount,
  currency = "PKR",
}: {
  amount?: number | null;
  currency?: string;
}) {
  if (!amount) return null;
  return (
    <span className="supplies-estimate-tag">
      + supplies about {money(amount, currency)}
    </span>
  );
}
