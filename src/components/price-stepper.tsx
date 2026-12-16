"use client";
import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { money } from "@/lib/utils";
import { PRICE_STEP, clampToBand, type Band } from "@/modules/requests/price";

/**
 * Chooses a price inside the allowed band in Rs 100 steps, with quick choices around the standard
 * price. The database checks the band again; this only keeps the choice sensible.
 */
export function PriceStepper({
  name,
  standard,
  band,
  currency = "PKR",
  initial,
  onChange,
}: {
  name: string;
  standard: number;
  band: Band;
  currency?: string;
  initial?: number | null;
  onChange?: (value: number) => void;
}) {
  const { t } = useI18n();
  const [value, setValue] = useState(() =>
    clampToBand(initial ?? standard, band),
  );
  const set = (next: number) => {
    const clamped = clampToBand(next, band);
    setValue(clamped);
    onChange?.(clamped);
  };
  const quick = [
    { label: t("price.standardChip"), value: standard },
    { label: "+10%", value: standard * 1.1 },
    { label: "+20%", value: standard * 1.2 },
  ];
  return (
    <div className="price-stepper">
      <div className="price-row">
        <button
          type="button"
          className="icon-button"
          aria-label={t("price.lower")}
          disabled={value <= band.min}
          onClick={() => set(value - PRICE_STEP)}
        >
          <Minus size={18} aria-hidden="true" />
        </button>
        <output className="price-value" aria-live="polite">
          <bdi>{money(value, currency)}</bdi>
        </output>
        <button
          type="button"
          className="icon-button"
          aria-label={t("price.higher")}
          disabled={value >= band.max}
          onClick={() => set(value + PRICE_STEP)}
        >
          <Plus size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="price-chips" role="group" aria-label={t("price.quick")}>
        {quick.map((q) => (
          <button
            type="button"
            key={q.label}
            className={
              "chip" + (clampToBand(q.value, band) === value ? " active" : "")
            }
            aria-pressed={clampToBand(q.value, band) === value}
            onClick={() => set(q.value)}
          >
            {q.label}
          </button>
        ))}
      </div>
      <small>
        {t("price.range", {
          standard: money(standard, currency),
          min: money(band.min, currency),
          max: money(band.max, currency),
        })}
      </small>
      <input type="hidden" name={name} value={value} />
    </div>
  );
}
