"use client";
import { featureOn } from "@/lib/brand";
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Clock,
  MapPin,
  Repeat,
  ShieldCheck,
  Star,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { Avatar } from "./care-ui";
import { ChoiceTile } from "./ui/tile";
import { Chip } from "./ui/chip";
import {
  dayTimes,
  groupByDay,
  localInputValue,
  nextDays,
} from "@/modules/care/profile-format";
import {
  distanceLabel,
  readPosition,
  type Position,
} from "@/modules/safety/location";
import { requestBooking } from "@/modules/bookings/actions";
import { MobileField } from "./mobile-field";
import { requestCourse } from "@/modules/courses/actions";
import { postOpenRequest } from "@/modules/requests/actions";
import { clampToBand, priceBand } from "@/modules/requests/price";
import { PriceStepper } from "./price-stepper";
import { useI18n } from "@/i18n/client";
import { genderOptions, preferenceText, weekdayText } from "@/i18n/labels";
import {
  availableProfessionals,
  courseProfessionals,
  coursePreview,
  professionalOpenTimes,
  type AvailableProfessional,
} from "@/modules/bookings/available";
import { visitInstant, visitTimeError } from "@/modules/bookings/validation";
import { type GenderPreference } from "@/modules/bookings/gender";
import { SubmitButton } from "./submit-button";
import { money } from "@/lib/utils";
import type { Service } from "@/modules/care/types";
import { OFFERS, keptChoice } from "@/modules/bookings/choice";
/** The "get offers from professionals near you" choice (an open request, migration 032). */
export function BookingWizard({
  services,
  requestKey,
  address,
  area,
  selected,
  preferred,
  timezone,
  cancellationHours,
  minimumNoticeHours,
  homePinned = false,
  hasEmergencyContact = true,
  openNoticeHours = 2,
  bandMinPercent = 70,
  bandMaxPercent = 150,
  openWindowMinutes = 60,
  freeCancelHours = 6,
  initialStart = "",
  preferredName,
  children,
}: {
  services: Service[];
  requestKey: string;
  address: string;
  area: string;
  selected?: string;
  preferred?: string;
  timezone: string;
  cancellationHours: number;
  minimumNoticeHours: number;
  homePinned?: boolean;
  hasEmergencyContact?: boolean;
  /** Open and private requests (migration 032); care-team requests and courses keep minimumNoticeHours. */
  openNoticeHours?: number;
  bandMinPercent?: number;
  bandMaxPercent?: number;
  openWindowMinutes?: number;
  freeCancelHours?: number;
  /** A start time picked on a professional's profile, as a datetime-local value. */
  initialStart?: string;
  /** The public name of the professional the patient came from. */
  preferredName?: string;
  /** Extra content for the summary column, under the live summary. */
  children?: ReactNode;
}) {
  const { t, text, rich, locale } = useI18n();
  const [single, singleAction, singlePending] = useActionState(
    requestBooking,
    {},
  );
  const [course, courseAction, coursePending] = useActionState(
    requestCourse,
    {},
  );
  const [open, openAction, openPending] = useActionState(postOpenRequest, {});
  const [mode, setMode] = useState<"single" | "course">("single");
  const [visits, setVisits] = useState(4);
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [courseDates, setCourseDates] = useState<string[]>([]);
  // Features the administrator switched off are not offered (the database refuses them too).
  const openOn = featureOn("openRequests");
  const coursesOn = featureOn("courses");
  const [chosen, setChosenState] = useState(preferred || !openOn ? "" : OFFERS);
  // Once the person picks, a refresh of the free professionals keeps their pick while it is still possible.
  const picked = useRef(false);
  function setChosen(value: string) {
    picked.current = true;
    setChosenState(value);
  }
  const offers = mode === "single" && chosen === OFFERS;
  const result = mode === "course" ? course : offers ? open : single;
  const action =
    mode === "course" ? courseAction : offers ? openAction : singleAction;
  const pending = singlePending || coursePending || openPending;
  const [price, setPrice] = useState<number | null>(null);
  const [teamNotice, setTeamNotice] = useState<string | null>(null);
  const [timeError, setTimeError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const errorSummary = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result.error) errorSummary.current?.focus();
  }, [result]);
  const [step, setStep] = useState(1);
  const [service, setService] = useState(
    services.some((s) => s.id === selected)
      ? selected!
      : (services[0]?.id ?? ""),
  );
  const [start, setStart] = useState(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(initialStart) ? initialStart : "",
  );
  // Free times of the professional the patient came from, for one-tap picking on step 2.
  const [openTimes, setOpenTimes] = useState<string[] | null>(null);
  useEffect(() => {
    if (!preferred || !service) return;
    let live = true;
    professionalOpenTimes({ provider: preferred, service })
      .then((times) => live && setOpenTimes(times))
      .catch(() => live && setOpenTimes([]));
    return () => {
      live = false;
    };
  }, [preferred, service]);
  const quickDays = nextDays(7, timezone);
  const startDay = start.slice(0, 10);
  const startTime = start.slice(11, 16);
  function pickStart(value: string) {
    setStart(value);
    setTimeError(null);
    const day = startWeekday(value);
    if (mode === "course" && day && weekdays.length === 0) setWeekdays([day]);
  }
  const [location, setLocation] = useState({ address, area });
  const [professionals, setProfessionals] = useState<
    AvailableProfessional[] | null
  >(null);
  const [gender, setGender] = useState<GenderPreference>("");
  const [pin, setPin] = useState<Position | null>(null);
  const [pinning, setPinning] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  async function pinHere() {
    setPinning(true);
    setPinError(null);
    const position = await readPosition();
    setPinning(false);
    if (position) setPin(position);
    else setPinError(t("wiz.locationFailed"));
  }
  const item = services.find((s) => s.id === service);
  const band = item
    ? priceBand(item.price_minor, bandMinPercent, bandMaxPercent)
    : null;
  const yourPrice =
    item && band ? clampToBand(price ?? item.price_minor, band) : null;
  const chosenName = professionals?.find((p) => p.id === chosen)?.public_name;
  /** Shows a fresh list, keeping the current or preferred professional only if they are on it. */
  function showProfessionals(request: Promise<AvailableProfessional[]>) {
    setProfessionals(null);
    request
      .then((list) => {
        setProfessionals(list);
        setChosenState((current) =>
          keptChoice(list, current, {
            mode,
            preferred,
            picked: picked.current,
          }),
        );
      })
      .catch(() => {
        setProfessionals([]);
        setChosenState((current) =>
          keptChoice([], current, { mode, preferred, picked: picked.current }),
        );
      });
  }
  function loadProfessionals(wanted: GenderPreference = gender) {
    showProfessionals(
      availableProfessionals({
        service,
        start,
        area: location.area,
        gender: wanted,
      }),
    );
  }
  function loadCourseProfessionals(
    dates: string[],
    wanted: GenderPreference = gender,
  ) {
    showProfessionals(
      courseProfessionals({
        service,
        area: location.area,
        dates,
        gender: wanted,
      }),
    );
  }
  function changeGender(wanted: GenderPreference) {
    setGender(wanted);
    if (mode === "course") loadCourseProfessionals(courseDates, wanted);
    else loadProfessionals(wanted);
  }
  /** ISO weekday (1 = Monday) of a datetime-local value, read as a calendar date. */
  function startWeekday(value: string): number {
    const day = new Date(value + ":00Z");
    if (Number.isNaN(day.getTime())) return 0;
    return day.getUTCDay() === 0 ? 7 : day.getUTCDay();
  }
  function toggleWeekday(day: number) {
    setWeekdays((current) =>
      current.includes(day)
        ? current.filter((d) => d !== day)
        : current.length >= 3
          ? current
          : [...current, day].sort((a, b) => a - b),
    );
  }
  /** Works out the course dates, then finds professionals free on all of them. */
  async function loadCourse(): Promise<string | null> {
    setProfessionals(null);
    const preview = await coursePreview({ start, weekdays, visits });
    if (preview.error || preview.dates.length === 0)
      return preview.error ?? t("wizard.checkSchedule");
    setCourseDates(preview.dates);
    loadCourseProfessionals(preview.dates);
    return null;
  }
  const visitDate = (iso: string) =>
    new Intl.DateTimeFormat(locale, {
      timeZone: timezone,
      weekday: "short",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  const dayName = (day: string) =>
    new Intl.DateTimeFormat(locale, {
      timeZone: "UTC",
      weekday: "short",
      day: "numeric",
      month: "short",
    }).format(new Date(day + "T12:00:00Z"));
  /** The visit time as people read it, from the datetime-local value. */
  const startLabel = start
    ? dayName(start.slice(0, 10)) + " · " + start.slice(11, 16)
    : null;
  function noticeError(
    value: string,
    hours = mode === "course" ? minimumNoticeHours : openNoticeHours,
  ): string | null {
    const instant = visitInstant(value, timezone);
    return instant && instant.getTime() < Date.now() + hours * 3600000
      ? t("wizard.minNotice", { hours })
      : null;
  }
  function goTo(next: number) {
    setStep(next);
    requestAnimationFrame(() => heading.current?.focus());
  }
  const priceText = !item
    ? null
    : offers && yourPrice !== null
      ? money(yourPrice, item.currency)
      : mode === "course" && courseDates.length
        ? money(item.price_minor * courseDates.length, item.currency)
        : money(item.price_minor, item.currency);
  const notYet = t("wiz.notChosen");
  return (
    <div className="booking-layout">
      <div className="surface booking-main">
        <div
          className="step-progress"
          aria-hidden
          style={{ ["--progress" as string]: ((step - 1) / 3) * 100 + "%" }}
        />
        <div className="step-indicator">
          {[t("wiz.step1"), t("wiz.step2"), t("wiz.step3"), t("wiz.step4")].map(
            (s, i) => (
              <span
                aria-current={step === i + 1 ? "step" : undefined}
                className={step === i + 1 ? "active" : ""}
                key={s}
              >
                <b>{i + 1}</b>
                {s}
              </span>
            ),
          )}
        </div>
        <h2 ref={heading} tabIndex={-1} className="mb-5">
          {[t("wiz.h1"), t("wiz.h2"), t("wiz.h3"), t("wiz.h4")][step - 1]}
        </h2>
        {result.error && (
          <div
            ref={errorSummary}
            tabIndex={-1}
            role="alert"
            className="notice error"
          >
            <strong>{t("wiz.notConfirmed")}</strong>
            <p>{text(result.error)}</p>
            <button
              className="text-button"
              type="button"
              onClick={() => goTo(2)}
            >
              {t("wiz.checkDetails")}
            </button>
          </div>
        )}
        {!services.length && (
          <p className="notice" role="status">
            {t("wiz.noServices")}
          </p>
        )}
        <form action={action} aria-busy={pending}>
          <fieldset disabled={pending} className="booking-fields">
            <input type="hidden" name="requestKey" value={requestKey} />
            <div hidden={step !== 1} className="stack">
              <div className="service-tiles">
                {services.map((s) => (
                  <ChoiceTile
                    key={s.id}
                    className="service-tile"
                    icon={
                      s.category === "physiotherapist" ? (
                        <Activity size={20} />
                      ) : (
                        <Stethoscope size={20} />
                      )
                    }
                  >
                    <input
                      type="radio"
                      name="service"
                      value={s.id}
                      checked={service === s.id}
                      onChange={() => {
                        setService(s.id);
                        setPrice(null);
                      }}
                    />
                    <div className="service-tile-body">
                      <strong>{s.name}</strong>
                      <p>{s.description}</p>
                      <span className="service-tile-meta">
                        <Chip icon={<Clock size={13} aria-hidden />}>
                          {t("common.minutes", { minutes: s.duration_minutes })}
                        </Chip>
                        <bdi className="service-tile-price">
                          {money(s.price_minor, s.currency)}
                        </bdi>
                      </span>
                    </div>
                  </ChoiceTile>
                ))}
              </div>
              <fieldset className="mode-tiles mt-4" hidden={!coursesOn}>
                <legend className="text-xs font-semibold mb-2">
                  {t("wiz.howMany")}
                </legend>
                <ChoiceTile icon={<CalendarDays size={20} />}>
                  <input
                    type="radio"
                    name="booking_mode"
                    checked={mode === "single"}
                    onChange={() => setMode("single")}
                  />
                  <div className="service-tile-body">
                    <strong>{t("wiz.single")}</strong>
                    <p>{t("wiz.singleText")}</p>
                  </div>
                </ChoiceTile>
                <ChoiceTile icon={<Repeat size={20} />}>
                  <input
                    type="radio"
                    name="booking_mode"
                    checked={mode === "course"}
                    onChange={() => setMode("course")}
                  />
                  <div className="service-tile-body">
                    <strong>{t("wiz.course")}</strong>
                    <p>{t("wiz.courseText")}</p>
                  </div>
                </ChoiceTile>
              </fieldset>
            </div>
            <div hidden={step !== 2}>
              <div className="form-stack">
                <label htmlFor="visit-start">
                  {t("wiz.dateTime", { timezone })}
                  <input
                    id="visit-start"
                    aria-invalid={!!timeError}
                    aria-describedby={
                      timeError ? "visit-time-error" : "visit-time-hint"
                    }
                    name="start"
                    type="datetime-local"
                    value={start}
                    onChange={(e) => pickStart(e.target.value)}
                    required={step === 2}
                  />
                </label>
                {timeError && (
                  <p
                    id="visit-time-error"
                    role="alert"
                    className="feedback error"
                  >
                    {text(timeError)}
                  </p>
                )}
                <div className="time-picker">
                  {preferred && openTimes && openTimes.length > 0 ? (
                    <>
                      <p className="time-picker-title">
                        {t("wiz.freeTimes", {
                          name: preferredName ?? t("wiz.thisProfessional"),
                        })}
                      </p>
                      {groupByDay(openTimes, timezone)
                        .slice(0, 4)
                        .map((group) => (
                          <div
                            key={group.day}
                            className="chip-row"
                            role="group"
                            aria-label={dayName(group.day)}
                          >
                            <span className="time-picker-day">
                              {dayName(group.day)}
                            </span>
                            {group.times.slice(0, 6).map((iso) => {
                              const value = localInputValue(iso, timezone);
                              return (
                                <button
                                  key={iso}
                                  type="button"
                                  className="chip"
                                  aria-pressed={start === value}
                                  onClick={() => pickStart(value)}
                                >
                                  {value.slice(11)}
                                </button>
                              );
                            })}
                          </div>
                        ))}
                    </>
                  ) : (
                    <>
                      <p className="time-picker-title">{t("wiz.quickPick")}</p>
                      <div
                        className="chip-row day-chips"
                        role="group"
                        aria-label={t("wiz.quickDays")}
                      >
                        {quickDays.map((day) => (
                          <button
                            key={day}
                            type="button"
                            className="chip day-chip"
                            aria-pressed={startDay === day}
                            onClick={() =>
                              pickStart(day + "T" + (startTime || "10:00"))
                            }
                          >
                            {dayName(day)}
                          </button>
                        ))}
                      </div>
                      <div
                        className="chip-row"
                        role="group"
                        aria-label={t("wiz.quickTimes")}
                      >
                        {dayTimes(8, 20, 60).map((time) => (
                          <button
                            key={time}
                            type="button"
                            className="chip"
                            aria-pressed={startTime === time}
                            disabled={!startDay}
                            onClick={() => pickStart(startDay + "T" + time)}
                          >
                            {time}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                {mode === "course" && (
                  <fieldset className="form-stack">
                    <legend className="text-xs font-semibold">
                      {t("wiz.schedule")}
                    </legend>
                    <label>
                      {t("wiz.visitCount")}
                      <select
                        name="visits"
                        value={visits}
                        onChange={(e) => setVisits(Number(e.target.value))}
                      >
                        {Array.from({ length: 11 }, (_, i) => i + 2).map(
                          (n) => (
                            <option key={n} value={n}>
                              {t("wiz.visits", { count: n })}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                    <div
                      className="weekday-picker"
                      role="group"
                      aria-label={t("wiz.repeatLabel")}
                    >
                      <span className="text-xs">{t("wiz.repeat")}</span>
                      {[1, 2, 3, 4, 5, 6, 7]
                        .map((d) => t(`day.${d}` as "day.1"))
                        .map((label, i) => (
                          <label key={label} className="check-label">
                            <input
                              type="checkbox"
                              name="weekdays"
                              value={i + 1}
                              checked={weekdays.includes(i + 1)}
                              disabled={
                                !weekdays.includes(i + 1) &&
                                weekdays.length >= 3
                              }
                              onChange={() => toggleWeekday(i + 1)}
                            />
                            {label}
                          </label>
                        ))}
                    </div>
                    <small>{t("wiz.repeatHint")}</small>
                  </fieldset>
                )}
                <label htmlFor="visit-area">
                  {t("find.area")}
                  <input
                    id="visit-area"
                    name="area"
                    value={location.area}
                    onChange={(e) =>
                      setLocation({ ...location, area: e.target.value })
                    }
                    minLength={2}
                    maxLength={100}
                    required={step === 2}
                    placeholder={t("wiz.areaExample")}
                  />
                </label>
                <div className="form-field">
                  <label htmlFor="visit-address">{t("wiz.address")}</label>
                  <textarea
                    id="visit-address"
                    name="address"
                    value={location.address}
                    onChange={(e) =>
                      setLocation({ ...location, address: e.target.value })
                    }
                    minLength={5}
                    maxLength={500}
                    required={step === 2}
                    rows={3}
                  />
                </div>
                {mode !== "course" && (
                  <MobileField
                    name="contact_phone"
                    consent={false}
                    required={false}
                    label={t("visit.contactLabel")}
                    hint={t("visit.contactHint")}
                  />
                )}
                {mode !== "course" && (
                  <fieldset className="supplies-pick">
                    <legend>Supplies</legend>
                    <label className="check-label">
                      <input type="checkbox" name="own_supplies" />I have my own
                      supplies (dressings, gloves, diapers…)
                    </label>
                    <label>
                      What you have or need (optional)
                      <input
                        name="supplies_note"
                        maxLength={300}
                        placeholder="For example: dressing kit at home, need gloves"
                      />
                    </label>
                    <small className="muted">
                      Anything the professional brings is listed after the visit
                      for you to approve, and paid to them directly.
                    </small>
                  </fieldset>
                )}
                <div className="form-field">
                  <input type="hidden" name="lat" value={pin?.lat ?? ""} />
                  <input type="hidden" name="lng" value={pin?.lng ?? ""} />
                  <button
                    type="button"
                    className="secondary-link"
                    onClick={pinHere}
                    disabled={pinning}
                  >
                    <MapPin size={16} aria-hidden="true" />
                    {pinning ? t("wiz.reading") : t("wiz.pinHere")}
                  </button>
                  <small role={pin || pinError ? "status" : undefined}>
                    {pin
                      ? pin.accuracy !== null
                        ? t("wiz.pinnedAccuracy", {
                            distance: distanceLabel(pin.accuracy),
                          })
                        : t("wiz.pinned")
                      : (pinError ??
                        (homePinned ? t("wiz.pinHome") : t("wiz.pinWhy")))}
                  </small>
                </div>
                <small id="visit-time-hint">
                  {t("wiz.timeHint", {
                    hours:
                      mode === "course" ? minimumNoticeHours : openNoticeHours,
                  })}
                </small>
              </div>
            </div>
            <div hidden={step !== 3}>
              <fieldset className="form-stack mb-5">
                <legend className="text-xs font-semibold mb-2">
                  {t("gender.label")}
                </legend>
                <div className="gender-picker">
                  {genderOptions(t).map((o) => (
                    <label className="check-label" key={o.label}>
                      <input
                        type="radio"
                        name="gender"
                        value={o.value}
                        checked={gender === o.value}
                        onChange={() => changeGender(o.value)}
                      />
                      {o.label}
                    </label>
                  ))}
                </div>
                <small>{t("wiz.genderHint")}</small>
              </fieldset>
              <fieldset className="stack">
                <legend className="sr-only">{t("wiz.step3")}</legend>
                {professionals === null && step === 3 && (
                  <p role="status" className="muted">
                    {t("wiz.finding")}
                  </p>
                )}
                {mode === "single" && openOn && (
                  <label className="choice-card recommended">
                    <input
                      type="radio"
                      name="provider"
                      value={OFFERS}
                      checked={chosen === OFFERS}
                      onChange={() => {
                        setChosen(OFFERS);
                        setTeamNotice(null);
                      }}
                    />
                    <div>
                      <strong>{t("wiz.offers")}</strong>
                      <p>
                        {t("wiz.offersText", { minutes: openWindowMinutes })}
                      </p>
                    </div>
                  </label>
                )}
                {offers && item && band && (
                  <div className="price-step">
                    <p className="text-xs font-semibold">
                      {t("wiz.yourPrice")}
                    </p>
                    <PriceStepper
                      key={service}
                      name="price"
                      standard={item.price_minor}
                      band={band}
                      currency={item.currency}
                      initial={price}
                      onChange={setPrice}
                    />
                    <small>{t("wiz.priceHint")}</small>
                  </div>
                )}
                <label className="choice-card">
                  <input
                    type="radio"
                    name="provider"
                    value=""
                    checked={chosen === ""}
                    onChange={() => setChosen("")}
                  />
                  <div>
                    <strong>{t("wiz.teamChoose")}</strong>
                    <p>{t("wiz.teamChooseText")}</p>
                    {teamNotice && chosen === "" && (
                      <small className="field-error" role="alert">
                        {teamNotice}
                      </small>
                    )}
                  </div>
                </label>
                {professionals?.map((p) => (
                  <label className="choice-card pro-choice" key={p.id}>
                    <input
                      type="radio"
                      name="provider"
                      value={p.id}
                      checked={chosen === p.id}
                      onChange={() => setChosen(p.id)}
                    />
                    <Avatar name={p.public_name} userId={p.id} />
                    <div>
                      <strong>{p.public_name}</strong>
                      <p>
                        {t("pro.experience", { years: p.experience_years })}
                      </p>
                      <small>
                        {p.review_count ? (
                          <>
                            <Star size={13} className="inline me-1" />
                            {t(
                              p.review_count === 1
                                ? "pro.ratingOne"
                                : "pro.ratingMany",
                              {
                                rating: p.rating?.toFixed(1),
                                count: p.review_count,
                              },
                            )}
                          </>
                        ) : (
                          t("pro.newHere")
                        )}
                      </small>
                    </div>
                  </label>
                ))}
                {professionals?.length === 0 && (
                  <p className="muted" role="status">
                    {t(
                      mode === "course"
                        ? gender
                          ? "wiz.noneCourseGender"
                          : "wiz.noneCourse"
                        : gender
                          ? "wiz.noneVisitGender"
                          : "wiz.noneVisit",
                    )}
                  </p>
                )}
              </fieldset>
            </div>
            {step === 4 && (
              <div>
                <p className="muted mb-5">{t("wiz.checkFirst")}</p>
                <dl className="detail-list">
                  <div>
                    <dt>{t("wiz.service")}</dt>
                    <dd>
                      {item?.name}
                      <small className="block">
                        {t("common.minutes", {
                          minutes: item?.duration_minutes,
                        })}
                      </small>
                    </dd>
                  </div>
                  {mode === "course" ? (
                    <div>
                      <dt>{t("wiz.schedule")}</dt>
                      <dd>
                        {t("wiz.scheduleSummary", {
                          count: courseDates.length,
                          days: weekdayText(t, weekdays),
                        })}
                        <ul className="course-dates">
                          {courseDates.map((iso) => (
                            <li key={iso}>{visitDate(iso)}</li>
                          ))}
                        </ul>
                        <small className="block">{timezone}</small>
                      </dd>
                    </div>
                  ) : (
                    <div>
                      <dt>{t("wiz.requestedTime")}</dt>
                      <dd>
                        {start.replace("T", " · ")}
                        <small className="block">{timezone}</small>
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt>{t("wiz.location")}</dt>
                    <dd>
                      {location.address}
                      <br />
                      {location.area}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("wiz.professional")}</dt>
                    <dd>
                      {offers
                        ? t("wiz.offersFrom")
                        : (chosenName ?? t("wiz.teamWillChoose"))}
                      {preferenceText(t, gender) && (
                        <small className="block">
                          {preferenceText(t, gender)}
                        </small>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>
                      {mode === "course"
                        ? t("wiz.coursePrice")
                        : offers
                          ? t("wiz.yourPrice")
                          : t("wiz.visitPrice")}
                    </dt>
                    <dd>
                      {item && offers && yourPrice !== null
                        ? t("wiz.yourPriceSummary", {
                            price: money(yourPrice, item.currency),
                            standard: money(item.price_minor, item.currency),
                          })
                        : item &&
                          (mode === "course"
                            ? t("wiz.perVisit", {
                                total: money(
                                  item.price_minor * courseDates.length,
                                  item.currency,
                                ),
                                each: money(item.price_minor, item.currency),
                              })
                            : money(item.price_minor, item.currency))}
                    </dd>
                  </div>
                </dl>
                {!hasEmergencyContact && (
                  <p className="notice">
                    {rich("wiz.contactNudge", {
                      profile: (
                        <Link className="text-link" href="/dashboard/profile">
                          {t("wiz.profileLink")}
                        </Link>
                      ),
                    })}
                  </p>
                )}
                <p className="muted mt-4">
                  {mode === "course"
                    ? t("wiz.cancelRule", { hours: cancellationHours })
                    : t("wiz.cancelRuleNew", { hours: freeCancelHours })}
                </p>
                <p className="notice">
                  <ShieldCheck size={16} className="inline me-2" />
                  {mode === "course"
                    ? chosenName
                      ? t("wiz.courseByPro", { name: chosenName })
                      : t("wiz.courseByTeam")
                    : offers
                      ? t("wiz.visitByOffers", { minutes: openWindowMinutes })
                      : chosenName
                        ? t("wiz.visitByPro", { name: chosenName })
                        : t("wiz.visitByTeam")}{" "}
                  {t("wiz.noPayment")}
                </p>
              </div>
            )}
            <div className="toolbar wizard-toolbar mt-5">
              {priceText && (
                <span className="wizard-total" aria-hidden>
                  <bdi>{priceText}</bdi>
                </span>
              )}
              {step > 1 && (
                <button
                  type="button"
                  className="secondary-link"
                  onClick={() => goTo(step - 1)}
                >
                  <ArrowLeft size={16} />
                  {t("common.back")}
                </button>
              )}
              {step < 4 ? (
                <button
                  type="button"
                  className="primary-link"
                  disabled={!item}
                  onClick={async (e) => {
                    const form = e.currentTarget.form;
                    if (
                      step === 2 &&
                      (!form?.reportValidity() ||
                        !start ||
                        location.area.trim().length < 2 ||
                        location.address.trim().length < 5)
                    )
                      return;
                    if (step === 2) {
                      const error =
                        visitTimeError(start, timezone) ?? noticeError(start);
                      setTimeError(error);
                      if (error) {
                        form
                          ?.querySelector<HTMLInputElement>("#visit-start")
                          ?.focus();
                        return;
                      }
                      if (mode === "course") {
                        const courseError = await loadCourse();
                        if (courseError) {
                          setTimeError(courseError);
                          return;
                        }
                      } else loadProfessionals();
                    }
                    if (step === 3 && mode === "single" && chosen === "") {
                      const error = noticeError(start, minimumNoticeHours);
                      setTeamNotice(error);
                      if (error) return;
                    }
                    goTo(step + 1);
                  }}
                >
                  {t("common.continue")} <ArrowRight size={16} />
                </button>
              ) : (
                <SubmitButton>
                  {mode === "course"
                    ? t("wiz.sendCourse")
                    : offers
                      ? t("wiz.postRequest", { minutes: openWindowMinutes })
                      : t("wiz.sendVisit")}
                </SubmitButton>
              )}
            </div>
          </fieldset>
        </form>
      </div>
      <aside className="booking-aside">
        <section
          className="surface booking-summary"
          aria-labelledby="booking-summary-title"
        >
          <p className="eyebrow" id="booking-summary-title">
            {t("wiz.summary")}
          </p>
          <ul>
            <li>
              <span className="summary-icon" aria-hidden>
                {item?.category === "physiotherapist" ? (
                  <Activity size={16} />
                ) : (
                  <Stethoscope size={16} />
                )}
              </span>
              <span>
                <small>{t("wiz.service")}</small>
                <b>{item?.name ?? notYet}</b>
                {item && (
                  <small>
                    {mode === "course" ? t("wiz.course") : t("wiz.single")} ·{" "}
                    {t("common.minutes", { minutes: item.duration_minutes })}
                  </small>
                )}
              </span>
            </li>
            <li>
              <span className="summary-icon" aria-hidden>
                <CalendarDays size={16} />
              </span>
              <span>
                <small>{t("wiz.when")}</small>
                <b>
                  {mode === "course" && courseDates.length
                    ? t("wiz.scheduleSummary", {
                        count: courseDates.length,
                        days: weekdayText(t, weekdays),
                      })
                    : (startLabel ?? notYet)}
                </b>
                {start && <small>{timezone}</small>}
              </span>
            </li>
            <li>
              <span className="summary-icon" aria-hidden>
                <MapPin size={16} />
              </span>
              <span>
                <small>{t("wiz.where")}</small>
                <b>{location.area.trim() || notYet}</b>
              </span>
            </li>
            <li>
              <span className="summary-icon" aria-hidden>
                <UserRound size={16} />
              </span>
              <span>
                <small>{t("wiz.professional")}</small>
                <b>
                  {step < 3
                    ? notYet
                    : offers
                      ? t("wiz.offersFrom")
                      : (chosenName ?? t("wiz.teamWillChoose"))}
                </b>
              </span>
            </li>
          </ul>
          {priceText && (
            <p className="summary-total">
              <span>
                {mode === "course"
                  ? t("wiz.coursePrice")
                  : offers
                    ? t("wiz.yourPrice")
                    : t("wiz.visitPrice")}
              </span>
              <bdi>{priceText}</bdi>
            </p>
          )}
          <p className="summary-note">
            <ShieldCheck size={14} aria-hidden /> {t("wiz.payLater")}
          </p>
        </section>
        {children}
      </aside>
    </div>
  );
}
