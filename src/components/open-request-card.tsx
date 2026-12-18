"use client";
import { Clock3, MapPin, UserRound, Zap } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { ActionForm } from "@/components/care-ui";
import { Countdown } from "@/components/live-refresh";
import { PriceStepper } from "@/components/price-stepper";
import { money } from "@/lib/utils";
import type { Band } from "@/modules/requests/price";
import type { OpenRequestRow } from "@/modules/care/types";
import {
  OwnSuppliesNote,
  SuppliesEstimate,
  SuppliesEstimateField,
} from "@/modules/supplies/fields";

/** "Offer my price": a price inside the band and an optional short note for the patient. */
export function OfferForm({
  booking,
  band,
  standard,
  initial,
  currency = "PKR",
  back,
  supplies,
}: {
  booking: string;
  band: Band;
  standard: number;
  initial: number | null;
  currency?: string;
  back: string;
  /** Show the supplies estimate field, with this starting value (minor units). */
  supplies?: { initial: number | null } | null;
}) {
  const { t } = useI18n();
  return (
    <details>
      <summary>{t("openreq.offerOwn")}</summary>
      <ActionForm
        op="offer"
        fields={{ p_booking: booking }}
        back={back}
        label={t("openreq.send")}
      >
        <PriceStepper
          name="p_price"
          standard={standard}
          band={band}
          currency={currency}
          initial={initial}
        />
        <label>
          {t("openreq.note")}
          <textarea
            name="p_note"
            maxLength={200}
            rows={2}
            placeholder={t("openreq.notePlaceholder")}
            dir="auto"
          />
        </label>
        {supplies && <SuppliesEstimateField initial={supplies.initial} />}
      </ActionForm>
    </details>
  );
}

/**
 * An open request as an eligible professional sees it: enough to decide (service, area, time, first
 * name, prices), never the address. Accept the patient's price or offer your own.
 */
export function OpenRequestCard({
  row,
  timezone,
  back,
  minutesLeft,
  currency = "PKR",
}: {
  row: OpenRequestRow;
  timezone: string;
  back: string;
  minutesLeft: number;
  currency?: string;
}) {
  const { t, dateTime } = useI18n();
  const band = { min: row.band_min_minor, max: row.band_max_minor };
  return (
    <article className="security-item request-card open-request">
      <div className="security-row">
        <h3>{row.service_name}</h3>
        <span className="request-tags">
          {row.urgent && (
            <span className="status-badge danger">
              <Zap size={13} aria-hidden="true" /> {t("openreq.urgent")}
            </span>
          )}
          <Countdown until={row.open_until} minutes={minutesLeft} />
        </span>
      </div>
      <div className="visit-meta">
        <span>
          <Clock3 size={14} />
          {dateTime(row.starts_at, timezone)} ·{" "}
          {t("common.minutes", { minutes: row.duration_minutes })}
        </span>
        <span>
          <MapPin size={14} />
          {row.area}
        </span>
        <span>
          <UserRound size={14} />
          {t("openreq.forPatient", { name: row.patient_first_name })}
        </span>
      </div>
      <p className="offer-facts">
        <strong>
          {t("openreq.patientPrice", {
            price: money(row.patient_price_minor, currency),
          })}
        </strong>
        <span>
          {t("openreq.standard", {
            price: money(row.standard_price_minor, currency),
          })}
        </span>
      </p>
      <OwnSuppliesNote own={row.own_supplies} note={row.supplies_note} />
      {row.my_offer_minor != null && (
        <div className="security-row">
          <span className="badge-soft">
            {t("openreq.yourOffer", {
              price: money(row.my_offer_minor, currency),
            })}{" "}
            <SuppliesEstimate
              amount={row.my_supplies_minor}
              currency={currency}
            />
          </span>
          <ActionForm
            op="withdraw-offer"
            fields={{ p_booking: row.booking_id }}
            back={back}
            label={t("openreq.withdraw")}
            variant="outline"
          />
        </div>
      )}
      <div className="request-actions">
        {row.my_offer_minor !== row.patient_price_minor && (
          <ActionForm
            op="offer"
            fields={{
              p_booking: row.booking_id,
              p_price: String(row.patient_price_minor),
              p_note: "",
            }}
            back={back}
            label={t("openreq.accept", {
              price: money(row.patient_price_minor, currency),
            })}
          />
        )}
        <OfferForm
          booking={row.booking_id}
          band={band}
          standard={row.standard_price_minor}
          initial={row.my_offer_minor ?? row.patient_price_minor}
          currency={currency}
          back={back}
          supplies={
            row.own_supplies ? null : { initial: row.my_supplies_minor ?? null }
          }
        />
      </div>
    </article>
  );
}
