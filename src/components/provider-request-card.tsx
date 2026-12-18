"use client";
import { Clock3, MapPin, UserRound } from "lucide-react";
import { useI18n } from "@/i18n/client";
import type { MessageKey } from "@/i18n/messages/en";
import { ActionForm, Badge } from "@/components/care-ui";

import { money } from "@/lib/utils";
import { declineReasons } from "@/modules/bookings/decline";
import type { ProviderRequest } from "@/modules/care/types";
import type { Band } from "@/modules/requests/price";
import { OfferForm } from "./open-request-card";
import {
  OwnSuppliesNote,
  SuppliesEstimateField,
} from "@/modules/supplies/fields";

/** The agreed decline reasons plus an optional note (required for Other). */
export function DeclineReasonFields() {
  const { t } = useI18n();
  return (
    <>
      <label>
        {t("common.reason")}
        <select name="reason_choice" required defaultValue="">
          <option value="" disabled>
            {t("req.chooseReason")}
          </option>
          {declineReasons.map((reason) => (
            <option key={reason} value={reason}>
              {t(("decline:" + reason) as MessageKey)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("req.note")}
        <input name="reason_note" maxLength={400} />
      </label>
    </>
  );
}

/** An open request as the chosen professional sees it: enough to decide, without the street address. */
export function ProviderRequestCard({
  request,
  timezone,
  back,
  offer,
}: {
  request: ProviderRequest;
  timezone: string;
  back: string;
  /** When set, the professional may also offer their own price (private requests, migration 032). */
  offer?: { band: Band; standard: number; mine: number | null };
}) {
  const { t, dateTime } = useI18n();
  return (
    <article className="security-item request-card">
      <div className="security-row">
        <h3>{request.service_name}</h3>
        <Badge status="Requested" label="Pending" />
      </div>
      <p className="muted text-xs">
        {t("common.minutes", { minutes: request.duration_minutes })} ·{" "}
        <bdi>{money(request.price_minor, request.currency)}</bdi>
      </p>
      <div className="visit-meta">
        <span>
          <Clock3 size={14} />
          {dateTime(request.starts_at, timezone)}
        </span>
        <span>
          <MapPin size={14} />
          {request.area}
        </span>
        <span>
          <UserRound size={14} />
          {t("req.patient", { label: request.patient_label })}
        </span>
      </div>
      <OwnSuppliesNote
        own={request.own_supplies}
        note={request.supplies_note}
      />
      <p className="notice">
        {t("req.respondBy", { time: dateTime(request.respond_by, timezone) })}
      </p>
      <div className="request-actions">
        <ActionForm
          op="accept"
          fields={{ p_booking: request.id }}
          back={back}
          label={t("req.accept")}
        >
          {!request.own_supplies && <SuppliesEstimateField />}
        </ActionForm>
        {offer && (
          <OfferForm
            booking={request.id}
            band={offer.band}
            standard={offer.standard}
            initial={offer.mine ?? request.price_minor}
            currency={request.currency}
            back={back}
            supplies={request.own_supplies ? null : { initial: null }}
          />
        )}
        <details>
          <summary>{t("req.decline")}</summary>
          <ActionForm
            op="decline"
            fields={{ p_booking: request.id }}
            back={back}
            label={t("req.declineButton")}
            variant="outline"
          >
            <DeclineReasonFields />
          </ActionForm>
        </details>
      </div>
    </article>
  );
}
