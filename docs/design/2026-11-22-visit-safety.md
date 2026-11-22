# Visit safety: check-in, SOS and emergency contacts

Status: approved by the owner · 22 November 2026 · roadmap item 1.3 (beyond SRS v1.0;
builds on NFR-010 and the concerns work in migration 023)

## Why
A home visit puts a stranger in a family's home and a professional, often a woman, alone in someone
else's. Families and professionals in Pakistan will only trust the service if the care team knows the
professional really arrived and left, and either side can raise an alarm in one tap. This is a launch
requirement for real users.

## Goals
- The care team sees where and when each visit really started and finished, and is alerted when a
  start or finish is far from the visit address or the location was not shared.
- The patient and the accepted professional can send an SOS from the visit page in one tap (plus a
  confirmation), which reaches every administrator at once, in the app and by email.
- Patients keep up to two emergency contacts; the professional sees them only after sending an SOS.

## Non-goals (for now)
- Continuous tracking, live maps or route history. Location is read only when the professional
  presses Start or Finish, or when someone sends an SOS.
- Map pin picking or address look-up (option 2; can be added on top later).
- Texting emergency contacts on SOS (needs the SMS/WhatsApp adapters, roadmap 1.6).
- Automatic "not started yet" alerts (need scheduled jobs, roadmap 1.7); this item only shows it.

## Anti-goals
- A professional at the door must never be stopped from starting because GPS is poor or the
  permission was refused (owner's decision: **flag, don't block**).
- A patient must not see the professional's coordinates, and a professional must not see a patient's
  family contacts in normal use.

## Approaches
1. **In-app safety on what exists (chosen by the owner):** browser location at Start/Finish and SOS,
   the patient's home spot from "Use my current location", distance worked out in the database, SOS as
   an urgent safety concern (reusing migration 023's admin alerts), emergency contacts in the profile.
   No new libraries or accounts.
2. Same plus an OpenStreetMap pin picker: more accurate for flats and lanes, but adds a map library,
   tile usage limits and more screens. Possible later on top of 1.
3. SOS that also texts emergency contacts: strongest alarm, but needs an SMS/WhatsApp provider (1.6).
   Option 1 is built so 1.6 can add this.

## Behaviour

### Visit location
- **Profile:** patients get a "Home location" row: *Use my current location* (reads the phone's
  position, shows "Saved · accurate to about 30 m") and *Remove*. Saving it also pins every upcoming
  visit (not yet started) at the same address that has no pin.
- **Booking form:** step 2 ("Plan your visit") gets an optional *I'm at the visit address now — use my
  location* button for this request. If it is not used, the database copies the profile's home spot
  when the visit address is the profile address (the form pre-fills it, so this is the usual case).
  Care courses pin every visit the same way.
- A visit with no pin still works; check-ins are then recorded without a distance.

### Start and finish (check-in, check-out)
- *Start this visit* and *Save record and complete visit* first ask the phone for its position
  (waiting up to 10 seconds), then submit. If the position is refused or times out, the visit still
  starts or finishes.
- The database records each check (start or finish): time, position, the phone's accuracy, distance
  to the visit pin, and a flag:
  - **Far from the address:** the distance is more than 500 m even after allowing for the reported
    accuracy (accuracy counted up to 500 m);
  - **Location not shared:** no position was sent.
  A check without a visit pin records the position and is not flagged.
- Every flagged check notifies all active administrators (in the app and by email), e.g.
  "Visit started 2.1 km from the address · Sara Ahmed · University Town".
- Who sees what on the visit page:
  - **Administrators:** a *Check-in and check-out* panel with times, distance, accuracy, flags and an
    "Open in map" link (OpenStreetMap) for each position; a "Not started — 20 min past the start
    time" line while a confirmed visit has not started.
  - **Professional:** their own checks with distance ("Checked in 40 m from the pinned address").
  - **Patient:** times only ("Sara checked in at 10:02 · finished at 11:05"), no positions or
    distances.

### SOS
- A red *SOS — I need help* button on the visit page for the patient and the accepted professional,
  from 1 hour before the start until 2 hours after the end, while the visit is Confirmed, In Progress
  or Completed.
- Pressing it asks "Send an emergency alert to the CareAtHome care team?" with *Send alert* /
  *Cancel*. Sending also tries to include the phone's position (up to 10 seconds; sent without it if
  refused).
- The database creates an urgent *Safety concern* report marked **SOS**, linked to the visit, with
  the position; every active administrator is notified at once ("SOS: Sara Ahmed needs help on a
  visit in University Town"). The concerns queue lists SOS reports first and labels them.
- A second press by the same person on the same visit within 10 minutes returns the same alert
  instead of creating another; SOS does not count toward the 5-reports-a-day limit.
- After sending, the screen shows "Alert sent to the care team at 10:42" and large tap-to-call
  buttons: **Rescue 1122**, **Police 15**, and, for the professional, the patient's emergency
  contacts. The existing concern flow tells the sender when an administrator takes it up
  (status *In review*) and the outcome.

### Emergency contacts
- Patients add up to 2 contacts in their profile: name, relationship (e.g. "Son"), phone, with edit
  and remove. The booking review step shows "Add an emergency contact in your profile" when there
  are none.
- Visible to: the patient; administrators (visit page and SOS report page); the accepted
  professional of a visit **only after they send an SOS on that visit**. Every read by an
  administrator or professional is audited.

### Privacy
- The privacy page gets a "Location" section: when location is read, who sees it, that home spots can
  be removed at any time, and that there is no tracking between Start and Finish.
- The site's security header changes from `geolocation=()` to `geolocation=(self)` so only
  CareAtHome's own pages can ask for location.

## Design (migration `025_visit_safety.sql`)
- `patient_profiles`: `home_lat`, `home_lng` (double precision, both or neither, valid ranges),
  `home_accuracy_m`, `home_located_at`.
- `bookings`: `visit_lat`, `visit_lng` (both or neither).
- `visit_checks`: `booking_id`, `kind` ('start' | 'finish'), `checked_at`, `lat`, `lng`,
  `accuracy_m`, `distance_m`, `flag` (null | 'far' | 'no_location'); one row per kind per visit; no
  client grants, read through functions.
- `emergency_contacts`: `patient_id`, `position` (1 – 2), `name`, `relationship`, `phone`; unique per
  patient and position; no client grants.
- `concern_reports`: `sos` boolean default false, `lat`, `lng`.
- Functions: `private.distance_m(lat1,lng1,lat2,lng2)` (haversine), `save_home_location`,
  `clear_home_location`, `save_emergency_contact(p_position,p_name,p_relationship,p_phone,p_delete)`,
  `emergency_contacts_for(p_booking)` (rules above, audited), `visit_checks_for(p_booking)` (role
  views above), `raise_sos(p_booking,p_lat,p_lng)`.
- Changed: `start_visit` and `complete_visit` take optional `p_lat`, `p_lng`, `p_accuracy`;
  `request_booking` and `request_course` take optional `p_lat`, `p_lng` and copy the home spot as
  above. Older calls keep working.
- Messages: `Location must be a valid position`, `SOS is available from 1 hour before to 2 hours
  after the visit`, `Add up to 2 emergency contacts`, `Check the emergency contact details`.

## Tasks
1. Database: migration 025 and PGlite tests (distance; flags far / no location / no pin; admin
   notifications; role views of checks; home spot copying and back-filling; SOS window, roles,
   de-duplication, admin alerts and queue order; emergency contact limits and visibility with audit).
2. App: location helper (10 s timeout, refusal handled), Start/Finish buttons, profile home location
   and emergency contacts, booking form button and review nudge, SOS button and panel, admin
   check-in panel and late line, SOS label in the concerns queue, privacy page section, security
   header; unit tests; Playwright spec; checks; docs.

## Builder's calls
- 500 m radius and the accuracy allowance, 10-second wait, 10-minute SOS de-duplication, the
  1-hour-before / 2-hours-after SOS window: constants in the migration, not admin settings yet.
- Positions are kept with the visit like other visit records; home spots are removed on request.
- Emergency numbers: Rescue 1122 and Police 15 only (nationwide); others can be added later.
- The other person on the visit is **not** told about an SOS: the danger may be that person.
- "Same address" means the same text after trimming spaces and ignoring capitals.
- The "Open in map" link sends a position to OpenStreetMap only when an administrator clicks it.
- Queue order: SOS first, then other urgent reports, then newest.

## As built (differences found while building)
- SOS waits at most 5 seconds for a position, not 10: speed matters more, and the call buttons show
  from the confirmation step on.
- A bad or half position never refuses Start, Finish or SOS; it counts as not shared.
- Changing the usual address in the profile removes the saved home location.
- Administrators see a patient's emergency contacts on the visit page only when that visit has an SOS,
  and on the SOS report page; both reads are audited. Patients read their own through
  `my_emergency_contacts()`.
- The emergency contact column is `slot` (1 or 2).
- The demo seed adds a confirmed visit starting 20 minutes after seeding, so check-in and SOS can be
  shown live.
