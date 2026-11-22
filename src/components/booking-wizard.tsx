"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, MapPin, ShieldCheck, Star } from "lucide-react";
import { distanceLabel, readPosition, type Position } from "@/modules/safety/location";
import { requestBooking } from "@/modules/bookings/actions";
import { requestCourse } from "@/modules/courses/actions";
import { weekdayLabel } from "@/modules/courses/display";
import {
  availableProfessionals,
  courseProfessionals,
  coursePreview,
  type AvailableProfessional,
} from "@/modules/bookings/available";
import { visitInstant, visitTimeError } from "@/modules/bookings/validation";
import {
  genderPreferenceOptions,
  preferenceLabel,
  type GenderPreference,
} from "@/modules/bookings/gender";
import { SubmitButton } from "./submit-button";
import { money } from "@/lib/utils";
import type { Service } from "@/modules/care/types";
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
}) {
  const [single, singleAction, singlePending] = useActionState(
    requestBooking,
    {},
  );
  const [course, courseAction, coursePending] = useActionState(
    requestCourse,
    {},
  );
  const [mode, setMode] = useState<"single" | "course">("single");
  const [visits, setVisits] = useState(4);
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [courseDates, setCourseDates] = useState<string[]>([]);
  const result = mode === "course" ? course : single;
  const action = mode === "course" ? courseAction : singleAction;
  const pending = singlePending || coursePending;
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
  const [start, setStart] = useState("");
  const [location, setLocation] = useState({ address, area });
  const [professionals, setProfessionals] = useState<
    AvailableProfessional[] | null
  >(null);
  const [chosen, setChosen] = useState("");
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
    else setPinError("We couldn't read your location. You can still send the request.");
  }
  const item = services.find((s) => s.id === service);
  const chosenName = professionals?.find((p) => p.id === chosen)?.public_name;
  /** Shows a fresh list, keeping the current or preferred professional only if they are on it. */
  function showProfessionals(request: Promise<AvailableProfessional[]>) {
    setProfessionals(null);
    request
      .then((list) => {
        setProfessionals(list);
        setChosen((current) =>
          list.some((p) => p.id === current)
            ? current
            : preferred && list.some((p) => p.id === preferred)
              ? preferred
              : "",
        );
      })
      .catch(() => {
        setProfessionals([]);
        setChosen("");
      });
  }
  function loadProfessionals(wanted: GenderPreference = gender) {
    showProfessionals(
      availableProfessionals({ service, start, area: location.area, gender: wanted }),
    );
  }
  function loadCourseProfessionals(dates: string[], wanted: GenderPreference = gender) {
    showProfessionals(
      courseProfessionals({ service, area: location.area, dates, gender: wanted }),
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
      return preview.error ?? "Check the course schedule.";
    setCourseDates(preview.dates);
    loadCourseProfessionals(preview.dates);
    return null;
  }
  const visitDate = (iso: string) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      weekday: "short",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  function noticeError(value: string): string | null {
    const instant = visitInstant(value, timezone);
    return instant &&
      instant.getTime() < Date.now() + minimumNoticeHours * 3600000
      ? `Choose a time at least ${minimumNoticeHours} hours from now so a professional has time to respond.`
      : null;
  }
  function goTo(next: number) {
    setStep(next);
    requestAnimationFrame(() => heading.current?.focus());
  }
  return (
    <div className="surface">
      <div className="step-indicator">
        {[
          "Choose care",
          "Plan your visit",
          "Choose a professional",
          "Review request",
        ].map((s, i) => (
          <span
            aria-current={step === i + 1 ? "step" : undefined}
            className={step === i + 1 ? "active" : ""}
            key={s}
          >
            <b>{i + 1}</b>
            {s}
          </span>
        ))}
      </div>
      <h2 ref={heading} tabIndex={-1} className="mb-5">
        {
          [
            "Choose your care service",
            "Plan your visit",
            "Who would you like to visit?",
            "Review your request",
          ][step - 1]
        }
      </h2>
      {result.error && (
        <div
          ref={errorSummary}
          tabIndex={-1}
          role="alert"
          className="notice error"
        >
          <strong>Your request has not been confirmed.</strong>
          <p>{result.error}</p>
          <button className="text-button" type="button" onClick={() => goTo(2)}>
            Check visit details
          </button>
        </div>
      )}
      {!services.length && (
        <p className="notice" role="status">
          There are no services available to book right now. Please contact your
          care team through Support.
        </p>
      )}
      <form action={action} aria-busy={pending}>
        <fieldset disabled={pending} className="booking-fields">
          <input type="hidden" name="requestKey" value={requestKey} />
          <div hidden={step !== 1} className="stack">
            {services.map((s) => (
              <label className="choice-card" key={s.id}>
                <input
                  type="radio"
                  name="service"
                  value={s.id}
                  checked={service === s.id}
                  onChange={() => setService(s.id)}
                />
                <div>
                  <strong>{s.name}</strong>
                  <p>{s.description}</p>
                  <small>
                    {s.duration_minutes} minutes ·{" "}
                    {money(s.price_minor, s.currency)}
                  </small>
                </div>
              </label>
            ))}
            <fieldset className="stack mt-4">
              <legend className="text-xs font-semibold mb-2">
                How many visits?
              </legend>
              <label className="choice-card">
                <input
                  type="radio"
                  name="booking_mode"
                  checked={mode === "single"}
                  onChange={() => setMode("single")}
                />
                <div>
                  <strong>Single visit</strong>
                  <p>One home visit at a time that suits you.</p>
                </div>
              </label>
              <label className="choice-card">
                <input
                  type="radio"
                  name="booking_mode"
                  checked={mode === "course"}
                  onChange={() => setMode("course")}
                />
                <div>
                  <strong>Care course</strong>
                  <p>
                    2 to 12 visits on a weekly schedule with the same
                    professional, accepted together.
                  </p>
                </div>
              </label>
            </fieldset>
          </div>
          <div hidden={step !== 2}>
            <div className="form-stack">
              <label htmlFor="visit-start">
                Date and time · {timezone}
                <input
                  id="visit-start"
                  aria-invalid={!!timeError}
                  aria-describedby={
                    timeError ? "visit-time-error" : "visit-time-hint"
                  }
                  name="start"
                  type="datetime-local"
                  value={start}
                  onChange={(e) => {
                    setStart(e.target.value);
                    setTimeError(null);
                    const day = startWeekday(e.target.value);
                    if (mode === "course" && day && weekdays.length === 0)
                      setWeekdays([day]);
                  }}
                  required={step === 2}
                />
              </label>
              {timeError && (
                <p
                  id="visit-time-error"
                  role="alert"
                  className="feedback error"
                >
                  {timeError}
                </p>
              )}
              {mode === "course" && (
                <fieldset className="form-stack">
                  <legend className="text-xs font-semibold">
                    Course schedule
                  </legend>
                  <label>
                    Number of visits
                    <select
                      name="visits"
                      value={visits}
                      onChange={(e) => setVisits(Number(e.target.value))}
                    >
                      {Array.from({ length: 11 }, (_, i) => i + 2).map((n) => (
                        <option key={n} value={n}>
                          {n} visits
                        </option>
                      ))}
                    </select>
                  </label>
                  <div
                    className="weekday-picker"
                    role="group"
                    aria-label="Repeat on, up to 3 days"
                  >
                    <span className="text-xs">Repeat on (up to 3 days)</span>
                    {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                      (label, i) => (
                        <label key={label} className="check-label">
                          <input
                            type="checkbox"
                            name="weekdays"
                            value={i + 1}
                            checked={weekdays.includes(i + 1)}
                            disabled={
                              !weekdays.includes(i + 1) && weekdays.length >= 3
                            }
                            onChange={() => toggleWeekday(i + 1)}
                          />
                          {label}
                        </label>
                      ),
                    )}
                  </div>
                  <small>
                    Visits repeat each chosen day at the same time, starting
                    from the date above.
                  </small>
                </fieldset>
              )}
              <label htmlFor="visit-area">
                Service area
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
                  placeholder="e.g. University Town, Peshawar"
                />
              </label>
              <div className="form-field">
                <label htmlFor="visit-address">Visit address</label>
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
                  {pinning
                    ? "Reading your location…"
                    : "I'm at the visit address now — use my location"}
                </button>
                <small role={pin || pinError ? "status" : undefined}>
                  {pin
                    ? `Location pinned for this request${pin.accuracy !== null ? ` (accurate to about ${distanceLabel(pin.accuracy)})` : ""}.`
                    : (pinError ??
                      (homePinned
                        ? "Optional. Your saved home location is used when this is your usual address."
                        : "Optional. It helps your care team confirm your professional arrived."))}
                </small>
              </div>
              <small id="visit-time-hint">
                Choose a time at least {minimumNoticeHours} hours from now and
                within the next 180 days, so a professional has time to respond.
              </small>
            </div>
          </div>
          <div hidden={step !== 3}>
            <fieldset className="form-stack mb-5">
              <legend className="text-xs font-semibold mb-2">
                Professional’s gender
              </legend>
              <div className="gender-picker">
                {genderPreferenceOptions.map((o) => (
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
              <small>
                Only matching professionals are shown, and your care team keeps
                to your choice if they choose for you.
              </small>
            </fieldset>
            <fieldset className="stack">
              <legend className="sr-only">Choose a professional</legend>
              {professionals === null && step === 3 && (
                <p role="status" className="muted">
                  Finding professionals who are free at that time…
                </p>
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
                  <strong>Let the care team choose</strong>
                  <p>
                    Your care team offers the visit to someone free at that
                    time. They still have to accept it.
                  </p>
                </div>
              </label>
              {professionals?.map((p) => (
                <label className="choice-card" key={p.id}>
                  <input
                    type="radio"
                    name="provider"
                    value={p.id}
                    checked={chosen === p.id}
                    onChange={() => setChosen(p.id)}
                  />
                  <div>
                    <strong>{p.public_name}</strong>
                    <p>{p.experience_years} years’ experience</p>
                    <small>
                      {p.review_count ? (
                        <>
                          <Star size={13} className="inline me-1" />
                          {p.rating?.toFixed(1)} ({p.review_count}{" "}
                          {p.review_count === 1 ? "review" : "reviews"})
                        </>
                      ) : (
                        "New on CareAtHome"
                      )}
                    </small>
                  </div>
                </label>
              ))}
              {professionals?.length === 0 && (
                <p className="muted" role="status">
                  {(mode === "course"
                    ? "No one is free on every date"
                    : "No one is free at that time") +
                    (gender ? " who matches your choice" : "") +
                    ". You can still send the request and the care team will help."}
                </p>
              )}
            </fieldset>
          </div>
          {step === 4 && (
            <div>
              <p className="muted mb-5">
                Check these details before sending. You can go back to make
                changes.
              </p>
              <dl className="detail-list">
                <div>
                  <dt>Care service</dt>
                  <dd>
                    {item?.name}
                    <small className="block">
                      {item?.duration_minutes} minutes
                    </small>
                  </dd>
                </div>
                {mode === "course" ? (
                  <div>
                    <dt>Course schedule</dt>
                    <dd>
                      {courseDates.length} visits · {weekdayLabel(weekdays)}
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
                    <dt>Requested time</dt>
                    <dd>
                      {start.replace("T", " · ")}
                      <small className="block">{timezone}</small>
                    </dd>
                  </div>
                )}
                <div>
                  <dt>Visit location</dt>
                  <dd>
                    {location.address}
                    <br />
                    {location.area}
                  </dd>
                </div>
                <div>
                  <dt>Professional</dt>
                  <dd>
                    {chosenName ?? "Your care team will choose"}
                    {preferenceLabel(gender) && (
                      <small className="block">{preferenceLabel(gender)}</small>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>{mode === "course" ? "Course price" : "Visit price"}</dt>
                  <dd>
                    {item &&
                      (mode === "course"
                        ? `${money(item.price_minor * courseDates.length, item.currency)} · ${money(item.price_minor, item.currency)} per visit`
                        : money(item.price_minor, item.currency))}
                  </dd>
                </div>
              </dl>
              {!hasEmergencyContact && (
                <p className="notice">
                  Add an emergency contact in your{" "}
                  <Link className="text-link" href="/dashboard/profile">
                    profile
                  </Link>{" "}
                  so the care team can reach your family in an emergency.
                </p>
              )}
              <p className="muted mt-4">
                You can cancel or reschedule up to {cancellationHours} hours
                before the visit. After that, contact your care team for help.
              </p>
              <p className="notice">
                <ShieldCheck size={16} className="inline me-2" />
                {mode === "course"
                  ? chosenName
                    ? `${chosenName} will accept or decline the whole course, and you'll be notified either way.`
                    : "Your care team will offer the whole course to a professional, who must accept it before any visit is confirmed."
                  : chosenName
                    ? `${chosenName} will accept or decline your request, and you'll be notified either way.`
                    : "Your care team will offer this visit to a professional, who must accept it before it is confirmed."}{" "}
                No real payment is collected.
              </p>
            </div>
          )}
          <div className="toolbar mt-5">
            {step > 1 && (
              <button
                type="button"
                className="secondary-link"
                onClick={() => goTo(step - 1)}
              >
                <ArrowLeft size={16} />
                Back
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
                  goTo(step + 1);
                }}
              >
                Continue <ArrowRight size={16} />
              </button>
            ) : (
              <SubmitButton>
                {mode === "course"
                  ? "Send course request"
                  : "Send visit request"}
              </SubmitButton>
            )}
          </div>
        </fieldset>
      </form>
    </div>
  );
}
