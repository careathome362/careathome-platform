# Female or male professional choice

Status: approved by the owner · 22 November 2026 · roadmap item 1.1 (beyond SRS v1.0)

## Why
Many Pakistani families, especially for women patients, need to choose the professional's gender.
This is a launch requirement for real users.

## Agreed behaviour
- Professionals record `Female` or `Male` on their profile (required in the form; older profiles
  stay unset and are left out of matches where a preference is set).
- Patients choose No preference / Female professional / Male professional in the booking form's
  "Who" step for single visits and care courses; the free-professional list follows the choice.
- Search gets a gender filter and cards show, for example, "Female nurse".
- "Let the care team choose" keeps the preference; the administrator's offer list only shows
  matching professionals.
- The database refuses to attach a non-matching professional to a visit with a preference, on every
  path, with `This professional does not match the requested gender`.

## Approaches
1. **One rule on bookings (chosen):** a trigger checks whenever a professional is attached or the
   preference changes, so every current and future path is covered.
2. A check in each booking function: about eight places to change and easy to miss later.

## Design (migration `024_gender_preference.sql`)
- `provider_profiles.gender`, `bookings.gender_preference`, `care_courses.gender_preference`
  (`Female` | `Male` | null); trigger `bookings_gender_preference`.
- New optional `p_gender` on `save_provider`, `request_booking`, `request_course`,
  `discover_providers` (also returns `gender`) and `course_candidates`; older calls keep working.
- Invalid preference: `Choose a female or male professional, or no preference`.

## Tasks
1. Database: columns, trigger, function parameters; PGlite tests (matching, mismatching on request,
   offer and course hand-over, filters, profile saving).
2. App: profile field, booking-form preference with filtered lists, search filter and card label,
   offer lists filtered by the visit's preference; unit tests for schemas; checks; docs.

## Builder's calls
Per-booking choice only (a saved default can come later); only Female and Male.
