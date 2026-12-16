import { z } from "zod";

/** A phone position: degrees, plus the phone's reported accuracy in metres when it gives one. */
export type Position = { lat: number; lng: number; accuracy: number | null };

/** How long we wait for the phone before going ahead without a position. */
export const positionWaitMs = 10000;

/**
 * Asks the phone for its position once. Resolves null when location is refused, unsupported or
 * slower than `timeoutMs`, so callers can always carry on: safety checks flag, they never block.
 */
export function readPosition(
  timeoutMs = positionWaitMs,
  geo: Pick<Geolocation, "getCurrentPosition"> | undefined = globalThis
    .navigator?.geolocation,
): Promise<Position | null> {
  if (!geo) return Promise.resolve(null);
  return new Promise((resolve) => {
    let done = false;
    const finish = (value: Position | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    try {
      geo.getCurrentPosition(
        (p) =>
          finish({
            lat: p.coords.latitude,
            lng: p.coords.longitude,
            accuracy: Number.isFinite(p.coords.accuracy)
              ? p.coords.accuracy
              : null,
          }),
        () => finish(null),
        { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 },
      );
    } catch {
      finish(null);
    }
  });
}

/** A form value as a number within ±limit, or null: a bad position is treated as not shared. */
function bounded(limit: number, min = -limit) {
  return z.preprocess((value) => {
    const n =
      typeof value === "number"
        ? value
        : typeof value === "string" && value.trim() !== ""
          ? Number(value)
          : NaN;
    return Number.isFinite(n) && n >= min && n <= limit ? n : null;
  }, z.number().nullable());
}
export const latitudeField = bounded(90);
export const longitudeField = bounded(180);
export const accuracyField = bounded(100000, 0);

/** Same wording as the database's notifications: "40 m", "2.1 km". */
export function distanceLabel(metres: number): string {
  return metres >= 995
    ? `${(Math.round(metres / 100) / 10).toFixed(1)} km`
    : `${Math.round(metres / 10) * 10} m`;
}

export function flagLabel(flag: string | null | undefined): string | null {
  return flag === "far"
    ? "Far from the address"
    : flag === "no_location"
      ? "Location not shared"
      : null;
}

/** Opens the position on OpenStreetMap; the position leaves CareAtHome only when someone clicks it. */
export function mapLink(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;
}
