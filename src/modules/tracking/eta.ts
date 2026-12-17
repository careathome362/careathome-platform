/** Live tracking helpers: straight-line distance, a cautious arrival estimate and how fresh a position is. */

export type Point = { lat: number; lng: number };

/** Metres between two points on the earth (haversine), the same formula as private.distance_m. */
export function distanceMetres(a: Point, b: Point): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) *
      Math.cos(rad(b.lat)) *
      Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Minutes to arrive, rounded up to whole minutes. Roads are longer than a straight line (×1.4) and
 * city traffic averages about 22 km/h, so the estimate errs on the late side rather than promise too much.
 * Under 150 m counts as arriving (0).
 */
export function etaMinutes(metres: number): number {
  if (metres < 150) return 0;
  const road = metres * 1.4;
  return Math.max(1, Math.ceil(road / ((22 * 1000) / 60)));
}

/** A position older than this is shown as "last seen", not live. */
export const staleAfterMs = 3 * 60 * 1000;

export function isStale(locatedAt: string | null, now = Date.now()): boolean {
  return !locatedAt || now - Date.parse(locatedAt) > staleAfterMs;
}

/** "just now", "40 s ago", "3 min ago". */
export function agoLabel(locatedAt: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(locatedAt)) / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s} s ago`;
  return `${Math.round(s / 60)} min ago`;
}

/** The phone sends its position this often while sharing. */
export const shareEveryMs = 20000;
/** The patient's page asks for the latest position this often. */
export const followEveryMs = 15000;
