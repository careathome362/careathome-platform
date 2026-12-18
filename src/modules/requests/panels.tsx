import { SuppliesEstimate } from "@/modules/supplies/fields";
import { ShieldCheck, Star } from "lucide-react";
import { ActionForm, Avatar, Panel } from "@/components/care-ui";
import { Countdown, LiveRefresh } from "@/components/live-refresh";
import { PriceStepper } from "@/components/price-stepper";
import { Sheet } from "@/components/ui/sheet";
import { getI18n } from "@/i18n/server";
import type { MessageKey } from "@/i18n/messages/en";
import { money } from "@/lib/utils";
import { requestTime } from "@/modules/home/when";
import type { Booking, OfferRow } from "@/modules/care/types";
import { priceBand } from "./price";
import {
  cancellationOutcome,
  requestPhase,
  type CancellationPolicy,
} from "./status";
import { patientReasons, providerReasons } from "./validation";

type Settings = Record<string, unknown> | null | undefined;
const num = (v: unknown, fallback: number) =>
  typeof v === "number" ? v : Number(v ?? fallback) || fallback;

/** The policy numbers from settings, with the design's defaults. */
export function policyFrom(config: Settings) {
  return {
    freeHours: num(config?.patient_free_cancel_hours, 6),
    strikeHours: num(config?.provider_strike_hours, 12),
    feePercent: num(config?.late_cancel_fee_percent, 20),
    strikeLimit: num(config?.strike_limit, 3),
    strikeDays: num(config?.strike_window_days, 30),
    pauseDays: num(config?.pause_days, 7),
    bandMin: num(config?.price_band_min_percent, 70),
    bandMax: num(config?.price_band_max_percent, 150),
    windowMinutes: num(config?.open_request_minutes, 60),
    noticeMinutes: num(config?.min_notice_minutes, 120),
  };
}

/** The patient's open request: time left, offers as they arrive, and what to do when the hour ends. */
export async function OpenRequestPanel({
  booking,
  offers,
  standard,
  config,
  role,
  back,
}: {
  booking: Booking;
  offers: OfferRow[];
  standard: number;
  config: Settings;
  role: "patient" | "admin";
  back: string;
}) {
  const { t } = await getI18n();
  const now = requestTime();
  const phase = requestPhase(
    {
      status: booking.status,
      provider_id: booking.provider_id,
      open_until: booking.open_until ?? null,
    },
    now,
  );
  if (!phase) return null;
  const policy = policyFrom(config);
  const band = priceBand(standard, policy.bandMin, policy.bandMax);
  const yours = booking.patient_price_minor ?? booking.price_minor;
  const minutes = Math.max(
    0,
    Math.ceil((Date.parse(booking.open_until!) - now) / 60000),
  );
  return (
    <Panel
      id="offers"
      className="mb-5"
      title={phase === "offers" ? t("req.offersTitle") : t("req.noDealTitle")}
    >
      <LiveRefresh active={phase === "offers"} count={offers.length} />
      {phase === "offers" ? (
        <p className="status-line">
          <Countdown until={booking.open_until!} minutes={minutes} /> ·{" "}
          {t("req.yourPrice", { price: money(yours, booking.currency) })}
        </p>
      ) : (
        <p className="muted">{t("req.noDealText")}</p>
      )}
      {phase === "offers" &&
        (offers.length ? (
          offerList(offers, booking, role, back, t)
        ) : (
          <p className="muted" role="status">
            {t("req.waiting")}
          </p>
        ))}
      {phase === "no-deal" && role === "patient" && (
        <div className="stack">
          <ActionForm
            op="repost"
            fields={{ p_booking: booking.id }}
            back={back}
            label={t("req.repost")}
          >
            <PriceStepper
              name="p_price"
              standard={standard}
              band={band}
              currency={booking.currency}
              initial={yours}
            />
          </ActionForm>
          <ActionForm
            op="care-team"
            fields={{ p_booking: booking.id }}
            back={back}
            label={t("req.askTeam")}
            variant="outline"
          />
        </div>
      )}
    </Panel>
  );
}

type Translate = Awaited<ReturnType<typeof getI18n>>["t"];

/** Offer cards with a Choose button for the patient, cheapest first (offers_for orders them). */
function offerList(
  offers: OfferRow[],
  booking: Booking,
  role: "patient" | "admin",
  back: string,
  t: Translate,
) {
  return (
    <ul className="offer-list">
      {offers.map((o) => (
        <li className="offer-card" key={o.offer_id}>
          <div className="offer-head">
            <Avatar name={o.public_name ?? "?"} userId={o.provider_id} />
            <div>
              <strong>{o.public_name}</strong>
              <small>
                {[
                  o.gender
                    ? t(o.gender === "Female" ? "gender.female" : "gender.male")
                    : null,
                  o.experience_years != null
                    ? t("pro.experience", { years: o.experience_years })
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </div>
            <span className="offer-price">
              <bdi>{money(o.price_minor, booking.currency)}</bdi>
              <SuppliesEstimate
                amount={o.supplies_minor}
                currency={booking.currency}
              />
            </span>
          </div>
          <p className="offer-facts">
            {o.rating != null ? (
              <span>
                <Star size={13} aria-hidden="true" />{" "}
                {Number(o.rating).toFixed(1)}
              </span>
            ) : (
              <span>{t("pro.newHere")}</span>
            )}
            <span>{t("req.completed", { count: o.completed })}</span>
            <span>{t("req.cancelRate", { percent: o.cancellation_rate })}</span>
            {o.accepted_patient_price && (
              <span className="badge-soft">
                <ShieldCheck size={13} aria-hidden="true" />{" "}
                {t("req.acceptedYours")}
              </span>
            )}
          </p>
          {o.note && (
            <p className="offer-note" dir="auto">
              “{o.note}”
            </p>
          )}
          {role === "patient" && (
            <ActionForm
              op="choose-offer"
              fields={{ p_offer: o.offer_id }}
              back={back}
              label={t("req.choose", {
                price: money(o.price_minor, booking.currency),
              })}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * A private request whose professional offered a price of their own (migration 032): the patient can
 * choose it and the visit is confirmed at that price, or wait — the professional can still accept theirs.
 */
export async function CounterOfferPanel({
  booking,
  offers,
  role,
  back,
}: {
  booking: Booking;
  offers: OfferRow[];
  role: "patient" | "admin";
  back: string;
}) {
  const { t } = await getI18n();
  if (!offers.length) return null;
  return (
    <Panel id="offers" className="mb-5" title={t("req.counterTitle")}>
      <p className="muted">{t("req.counterText")}</p>
      {offerList(offers, booking, role, back, t)}
    </Panel>
  );
}

/**
 * Cancel a request or visit with a reason, saying first what it will mean (free, late with the fee, or
 * a strike). cancel_visit in migration 033 decides; this only explains.
 */
export async function CancelVisitSheet({
  booking,
  role,
  config,
  back,
  summary,
}: {
  booking: Booking;
  role: "patient" | "provider";
  config: Settings;
  back: string;
  summary: string;
}) {
  const { t } = await getI18n();
  const policy = policyFrom(config);
  const confirmed = booking.status === "Confirmed";
  const rules: CancellationPolicy = {
    freeHours: policy.freeHours,
    strikeHours: policy.strikeHours,
    feePercent: policy.feePercent,
  };
  const outcome = confirmed
    ? cancellationOutcome(booking.starts_at, role, requestTime(), rules)
    : { late: false, strike: false, feePercent: 0 };
  const consequence =
    role === "patient"
      ? !confirmed
        ? t("cancel.freeRequest")
        : outcome.late
          ? t("cancel.lateVisit", {
              hours: policy.freeHours,
              fee: policy.feePercent,
            })
          : t("cancel.freeVisit", { hours: policy.freeHours })
      : outcome.strike
        ? t("cancel.proStrike", {
            hours: policy.strikeHours,
            limit: policy.strikeLimit,
            days: policy.strikeDays,
            pause: policy.pauseDays,
          })
        : t("cancel.proReopen");
  const reasons = role === "patient" ? patientReasons : providerReasons;
  return (
    <Sheet trigger={summary} className="mt-5 cancel-sheet">
      <ActionForm
        op="cancel-visit"
        fields={{ p_booking: booking.id }}
        back={back}
        label={
          role === "patient" && !confirmed
            ? t("cancel.confirmRequest")
            : t("cancel.confirm")
        }
        variant="outline"
      >
        <label>
          {t("cancel.reason")}
          <select name="p_reason_code" required defaultValue="">
            <option value="" disabled>
              {t("cancel.choose")}
            </option>
            {reasons.map((r) => (
              <option key={r} value={r}>
                {t(("reason:" + r) as MessageKey)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("cancel.note")}
          <textarea name="p_note" maxLength={300} rows={2} />
          <small>{t("cancel.noteHint")}</small>
        </label>
        <p
          className={
            "notice" + (outcome.late || outcome.strike ? " warning" : "")
          }
        >
          {consequence}
        </p>
        {role === "provider" && (
          <small className="muted">{t("cancel.unsafeHint")}</small>
        )}
      </ActionForm>
    </Sheet>
  );
}
