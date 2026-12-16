/**
 * Suggested professionals for a visit (SRS v1.1 FR-048, FR-049, BR-009).
 *
 * A documented, rule-based score, not AI. It only ranks professionals that the database has already found
 * eligible (verified, active, offers the service, covers the area, free at that time with the travel buffer,
 * matching any female/male preference). The administrator sees the reasons and may choose anyone on the list;
 * the database rechecks eligibility when the offer is sent and again when the professional accepts.
 *
 * Points, out of 100:
 *   - Patient asked for this professional ............ 25
 *   - Has cared for this patient before (completed) ... 15
 *   - Rating, weighted by number of reviews ........... up to 25
 *   - Years of experience (10 or more = full) ......... up to 15
 *   - Documents checked by the care team .............. 10
 *   - Light workload that day (0 visits = full) ....... up to 10
 */
export type SuggestionInput = {
  id: string;
  public_name: string;
  experience_years: number;
  rating?: number | null;
  review_count?: number;
  documents_checked?: boolean;
};

export type SuggestionContext = {
  preferredProviderId: string | null;
  /** Professionals who completed a visit for this patient before. */
  previousCarers: ReadonlySet<string>;
  /** Other confirmed or in-progress visits each professional has on the visit's day. */
  visitsThatDay: ReadonlyMap<string, number>;
};

export type ReasonCode =
  | "preferred"
  | "continuity"
  | "rating"
  | "experience"
  | "documents"
  | "workload";

export type Suggestion = {
  id: string;
  name: string;
  score: number;
  reasons: { code: ReasonCode; points: number; detail: string }[];
};

/** Reviews below this count pull the rating towards a neutral 3 stars, so one 5-star review does not win. */
const PRIOR_REVIEWS = 3;
const NEUTRAL_RATING = 3;

export function scoreProfessional(
  p: SuggestionInput,
  ctx: SuggestionContext,
): Suggestion {
  const reasons: Suggestion["reasons"] = [];
  const add = (code: ReasonCode, points: number, detail: string) => {
    const rounded = Math.round(points * 10) / 10;
    if (rounded > 0) reasons.push({ code, points: rounded, detail });
  };
  if (ctx.preferredProviderId === p.id)
    add("preferred", 25, "The patient asked for this professional");
  if (ctx.previousCarers.has(p.id))
    add("continuity", 15, "Has cared for this patient before");
  const count = Math.max(0, p.review_count ?? 0);
  const rating =
    typeof p.rating === "number" && count > 0 ? p.rating : NEUTRAL_RATING;
  const weighted =
    (rating * count + NEUTRAL_RATING * PRIOR_REVIEWS) / (count + PRIOR_REVIEWS);
  // 1 star = 0 points, 5 stars = 25 points.
  add(
    "rating",
    (Math.min(5, Math.max(1, weighted)) - 1) * (25 / 4),
    count > 0
      ? `Rated ${rating.toFixed(1)} from ${count} review${count === 1 ? "" : "s"}`
      : "No reviews yet",
  );
  const years = Math.max(0, p.experience_years || 0);
  add(
    "experience",
    Math.min(years, 10) * 1.5,
    `${years} year${years === 1 ? "" : "s"} of experience`,
  );
  if (p.documents_checked)
    add("documents", 10, "Documents checked by the care team");
  const busy = ctx.visitsThatDay.get(p.id) ?? 0;
  add(
    "workload",
    Math.max(0, 10 - busy * 2.5),
    busy
      ? `${busy} other visit${busy === 1 ? "" : "s"} that day`
      : "No other visits that day",
  );
  const score = Math.round(reasons.reduce((sum, r) => sum + r.points, 0));
  return { id: p.id, name: p.public_name, score, reasons };
}

/** Highest score first; ties go to more experience, then name, so the order is stable. */
export function rankProfessionals(
  list: readonly SuggestionInput[],
  ctx: SuggestionContext,
): Suggestion[] {
  const byId = new Map(list.map((p) => [p.id, p]));
  return list
    .map((p) => scoreProfessional(p, ctx))
    .sort(
      (a, b) =>
        b.score - a.score ||
        (byId.get(b.id)!.experience_years || 0) -
          (byId.get(a.id)!.experience_years || 0) ||
        a.name.localeCompare(b.name),
    );
}

/** The assignment note records the suggestion, so the history shows when an administrator chose someone else. */
export function assignmentNote(top: Suggestion | undefined): string {
  return top
    ? `Eligibility and availability reviewed. Top suggestion: ${top.name} (${top.score}/100).`
    : "Eligibility and availability reviewed";
}

/** The day key (YYYY-MM-DD) of an instant in the service timezone. */
export function dayIn(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}
