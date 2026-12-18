import Link from "next/link";
import { Clock3, MapPin, UserRound } from "lucide-react";
import { Badge, Empty, PageHeading, Panel } from "@/components/care-ui";
import { SubmitButton } from "@/components/submit-button";
import { Sheet } from "@/components/ui/sheet";
import { TripMap } from "@/components/trip-map";
import { getI18n } from "@/i18n/server";
import { bookingStatusLabel } from "@/modules/bookings/status";
import {
  acceptFamily,
  inviteFamily,
  removeFamily,
  setFamilyLevel,
} from "@/modules/family/actions";
import { requestTime } from "@/modules/home/when";
import { mapTiles } from "@/modules/tracking/tiles";
import type { Trip } from "@/modules/tracking/actions";
import type { SectionProps } from "./types";

type Member = {
  id: string;
  email: string;
  name: string;
  relationship: string;
  level: "updates" | "care";
  accepted_at: string | null;
};
type Followed = {
  id: string;
  patient_id: string;
  patient_name: string;
  relationship: string;
  level: "updates" | "care";
  accepted: boolean;
};
type FamilyVisit = {
  id: string;
  service: string;
  starts_at: string;
  ends_at: string;
  status: string;
  professional: string | null;
  provider_id: string | null;
  area: string;
  accepted: boolean;
};
type Note = {
  booking_id: string;
  visit_at: string;
  author_name: string;
  observations: string;
  patient_report: string | null;
};
const rows = <T,>(data: unknown) => (Array.isArray(data) ? data : []) as T[];
const first = (name: string) => name.split(/[\s·]+/)[0];

/** Family access (B9): the patient invites and manages family; followers see the people they follow. */
export async function FamilySection({ account, query }: SectionProps) {
  const { client, profile } = account;
  const { t } = await getI18n();
  const patient = profile.role === "patient";
  const [mine, follow] = await Promise.all([
    patient ? client.rpc("my_family", {}) : Promise.resolve({ data: [] }),
    client.rpc("family_i_follow", {}),
  ]);
  const members = rows<Member>(mine.data);
  const followed = rows<Followed>(follow.data);
  const chosen = followed.find(
    (f) => f.accepted && f.patient_id === query.patient,
  );
  if (chosen) return <FollowerView account={account} followed={chosen} />;
  const waiting = followed.filter((f) => !f.accepted);
  const following = followed.filter((f) => f.accepted);

  return (
    <>
      <PageHeading
        title={t("family.title")}
        description={patient ? t("family.intro") : t("family.introFollower")}
      />
      {waiting.length > 0 && (
        <Panel title={t("family.waiting")}>
          <div className="family-list">
            {waiting.map((f) => (
              <div className="family-row" key={f.id}>
                <span className="avatar">
                  {first(f.patient_name).slice(0, 2)}
                </span>
                <div className="family-main">
                  <strong>{f.patient_name}</strong>
                  <span>
                    {t("family.waitingText", { name: first(f.patient_name) })}
                  </span>
                </div>
                <div className="family-actions">
                  <form action={acceptFamily}>
                    <input type="hidden" name="link" value={f.id} />
                    <SubmitButton>{t("family.accept")}</SubmitButton>
                  </form>
                  <form action={removeFamily}>
                    <input type="hidden" name="link" value={f.id} />
                    <SubmitButton variant="outline">
                      {t("family.decline")}
                    </SubmitButton>
                  </form>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}
      {following.length > 0 && (
        <Panel title={t("family.following")}>
          <div className="family-list">
            {following.map((f) => (
              <Link
                className="family-row link"
                key={f.id}
                href={"/dashboard/family?patient=" + f.patient_id}
              >
                <span className="avatar">
                  {first(f.patient_name).slice(0, 2)}
                </span>
                <div className="family-main">
                  <strong>{f.patient_name}</strong>
                  <span>
                    {f.level === "care"
                      ? t("family.levelCare")
                      : t("family.levelUpdates")}
                  </span>
                </div>
                <span className="secondary-link">{t("family.open")}</span>
              </Link>
            ))}
          </div>
        </Panel>
      )}
      {patient && (
        <div className="family-grid">
          <Panel
            title={t("family.invite")}
            description={t("family.inviteText")}
          >
            <form action={inviteFamily} className="form-stack">
              <label>
                {t("family.email")}
                <input
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="off"
                />
              </label>
              <label>
                {t("family.name")}
                <input
                  name="name"
                  required
                  minLength={2}
                  maxLength={100}
                  autoComplete="off"
                />
              </label>
              <label>
                {t("family.relationship")}
                <input
                  name="relationship"
                  maxLength={50}
                  placeholder={t("family.relationshipHint")}
                />
              </label>
              <fieldset className="family-levels">
                <legend>{t("family.level")}</legend>
                <LevelChoice t={t} defaultLevel="updates" />
              </fieldset>
              <p className="muted text-xs">{t("family.never")}</p>
              <SubmitButton>{t("family.send")}</SubmitButton>
            </form>
          </Panel>
          <Panel
            title={t("family.yours")}
            action={
              <small className="muted">
                {t("family.limit", { count: members.length })}
              </small>
            }
          >
            {members.length ? (
              <div className="family-list">
                {members.map((m) => (
                  <div className="family-row" key={m.id}>
                    <span className="avatar">{m.name.slice(0, 2)}</span>
                    <div className="family-main">
                      <strong>
                        {m.name}
                        {m.relationship ? " · " + m.relationship : ""}
                      </strong>
                      <span>{m.email}</span>
                      <span
                        className={
                          "family-state" + (m.accepted_at ? " on" : "")
                        }
                      >
                        {m.accepted_at
                          ? t("family.active")
                          : t("family.invited")}{" "}
                        ·{" "}
                        {m.level === "care"
                          ? t("family.levelCare")
                          : t("family.levelUpdates")}
                      </span>
                    </div>
                    <div className="family-actions">
                      <Sheet
                        trigger={t("family.change")}
                        label={m.name}
                        triggerClassName="secondary-link"
                      >
                        <form action={setFamilyLevel} className="form-stack">
                          <input type="hidden" name="link" value={m.id} />
                          <fieldset className="family-levels">
                            <legend>{t("family.level")}</legend>
                            <LevelChoice t={t} defaultLevel={m.level} />
                          </fieldset>
                          <SubmitButton>{t("family.change")}</SubmitButton>
                        </form>
                        <form action={removeFamily} className="mt-4">
                          <input type="hidden" name="link" value={m.id} />
                          <SubmitButton variant="outline">
                            {t("family.removeConfirm")}
                          </SubmitButton>
                        </form>
                      </Sheet>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted">{t("family.none")}</p>
            )}
          </Panel>
        </div>
      )}
      {!patient && !waiting.length && !following.length && (
        <Panel>
          <Empty
            kind="calendar"
            title={t("family.title")}
            description={t("family.introFollower")}
          />
        </Panel>
      )}
    </>
  );
}

function LevelChoice({
  t,
  defaultLevel,
}: {
  t: Awaited<ReturnType<typeof getI18n>>["t"];
  defaultLevel: "updates" | "care";
}) {
  return (
    <>
      {(["updates", "care"] as const).map((level) => (
        <label className="family-level" key={level}>
          <input
            type="radio"
            name="level"
            value={level}
            defaultChecked={defaultLevel === level}
          />
          <span>
            <strong>
              {t(level === "care" ? "family.levelCare" : "family.levelUpdates")}
            </strong>
            <small>
              {t(
                level === "care"
                  ? "family.levelCareText"
                  : "family.levelUpdatesText",
              )}
            </small>
          </span>
        </label>
      ))}
    </>
  );
}

async function FollowerView({
  account,
  followed,
}: {
  account: SectionProps["account"];
  followed: Followed;
}) {
  const { client } = account;
  const { t, status, dateTime } = await getI18n();
  const [v, n, c] = await Promise.all([
    client.rpc("family_visits", { p_patient: followed.patient_id }),
    followed.level === "care"
      ? client.rpc("family_notes", { p_patient: followed.patient_id })
      : Promise.resolve({ data: [] }),
    client.from("settings").select("timezone").single(),
  ]);
  const tz = c.data?.timezone ?? "Asia/Karachi";
  const now = requestTime();
  const visits = rows<FamilyVisit>(v.data);
  const notes = rows<Note>(n.data);
  const upcoming = visits
    .filter(
      (x) =>
        !["Completed", "Cancelled"].includes(x.status) &&
        Date.parse(x.ends_at) > now,
    )
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const past = visits.filter((x) => !upcoming.includes(x)).slice(0, 10);
  const next = upcoming[0];
  const name = first(followed.patient_name);
  const tripOpen =
    next &&
    next.status === "Confirmed" &&
    next.accepted &&
    Date.parse(next.starts_at) - 3 * 3600000 <= now &&
    now <= Date.parse(next.starts_at) + 2 * 3600000;
  const tripRow = tripOpen
    ? (await client.rpc("trip_for", { p_booking: next.id })).data
    : null;
  const td = (Array.isArray(tripRow) ? tripRow[0] : null) as Record<
    string,
    unknown
  > | null;
  const when = (x: unknown) => (x ? new Date(x as string).toISOString() : null);
  const trip: Trip | null = td
    ? {
        active: td.active === true,
        startedAt: when(td.started_at),
        lat: (td.lat as number | null) ?? null,
        lng: (td.lng as number | null) ?? null,
        accuracy: (td.accuracy_m as number | null) ?? null,
        locatedAt: when(td.located_at),
        homeLat: (td.home_lat as number | null) ?? null,
        homeLng: (td.home_lng as number | null) ?? null,
      }
    : null;
  const row = (x: FamilyVisit) => (
    <div className="family-visit" key={x.id}>
      <div className="family-visit-main">
        <strong>{x.service}</strong>
        <span>
          <Clock3 size={14} aria-hidden /> {dateTime(x.starts_at, tz)}
        </span>
        <span>
          <MapPin size={14} aria-hidden /> {x.area}
        </span>
        <span>
          <UserRound size={14} aria-hidden />{" "}
          {x.professional
            ? t("family.with", { name: x.professional })
            : t("family.finding")}
        </span>
      </div>
      <Badge
        status={x.status}
        label={status(bookingStatusLabel(x.status, !!x.provider_id))}
      />
    </div>
  );
  return (
    <>
      <Link href="/dashboard/family" className="text-link mb-4">
        {t("family.back")}
      </Link>
      <PageHeading
        title={t("family.careOf", { name })}
        description={t("family.careOfText", { name })}
      />
      {trip && (
        <TripMap
          booking={next.id}
          initial={trip}
          name={next.professional ?? t("who:Your professional")}
          tiles={mapTiles()}
        />
      )}
      <Panel title={t("family.next")}>
        {next ? row(next) : <p className="muted">{t("family.noNext")}</p>}
      </Panel>
      {upcoming.length > 1 && (
        <Panel title={t("family.upcoming")}>
          <div className="family-list">{upcoming.slice(1, 8).map(row)}</div>
        </Panel>
      )}
      {followed.level === "care" && (
        <Panel title={t("family.notes")}>
          {notes.length ? (
            <div className="family-list">
              {notes.map((x) => (
                <article className="family-note" key={x.booking_id}>
                  <small>
                    {dateTime(x.visit_at, tz)} ·{" "}
                    {t("family.notesBy", { name: x.author_name })}
                  </small>
                  <p>{x.observations}</p>
                  {x.patient_report && (
                    <p className="muted">{x.patient_report}</p>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <p className="muted">{t("family.noNotes")}</p>
          )}
        </Panel>
      )}
      {past.length > 0 && (
        <Panel title={t("family.past")}>
          <div className="family-list">{past.map(row)}</div>
        </Panel>
      )}
      <form action={removeFamily} className="mt-5">
        <input type="hidden" name="link" value={followed.id} />
        <SubmitButton variant="ghost">{t("family.leave")}</SubmitButton>
      </form>
    </>
  );
}
