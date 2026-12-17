# Live visit tracking (B4), 18 Dec 2026

Approved by the supervisor on 17/12/2026 ("build professionally").

## How it works

- **Professional:** from 3 hours before a confirmed visit, the visit page (and Today) shows
  "I'm on the way". Tapping it asks the phone for its position, tells the patient (notification
  and email "Your professional is on the way"), and then sends the position every 20 seconds while
  the page is open. The screen is kept awake where the phone allows it. "Stop sharing" ends it.
- **Patient:** the visit page shows a card from 3 hours before the visit. Once the professional sets
  off it becomes a live map with both points, the distance, and an arrival estimate ("About 12 min").
  It refreshes every 15 seconds while visible; an old position shows as "Last seen 4 min ago".
- **Administrator:** sees the same map on the visit page, for safety and support.

## Privacy and safety

- Only the latest position is stored (`private.visit_trips`, one row per visit). There is no trail.
- The row is deleted when the visit starts, is cancelled, is moved to another time or professional,
  the professional stops sharing, or 2 hours after the start time. Nothing remains afterwards, so
  there is nothing to export or erase later.
- Only the visit's patient, its accepted professional and administrators can read it
  (`public.trip_for`); the table is not reachable from the app at all.
- The arrival estimate is cautious: straight-line distance x1.4 at 22 km/h, rounded up.

## Map tiles

OpenStreetMap's tile server, with attribution (fine for a pilot). Set `MAP_TILE_URL` and
`MAP_TILE_ATTRIBUTION` to a paid tile provider before heavy use; the page's CSP follows the setting.

Migration: `050_live_tracking.sql`. Tests: `tests/db/live-tracking.test.ts`, `tests/unit/tracking-eta.test.ts`.
