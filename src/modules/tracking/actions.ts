"use server";
import { featureOffMessage } from "@/lib/brand";
import { z } from "zod";
import { requireAccount } from "@/modules/accounts/session";
import {
  accuracyField,
  latitudeField,
  longitudeField,
} from "@/modules/safety/location";

export type Trip = {
  active: boolean;
  startedAt: string | null;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  locatedAt: string | null;
  homeLat: number | null;
  homeLng: number | null;
};

const id = z.uuid();
const position = z.object({
  lat: latitudeField,
  lng: longitudeField,
  accuracy: accuracyField,
});
type Position = { lat: number; lng: number; accuracy: number | null } | null;

function clean(p: Position) {
  const r = position.safeParse({
    lat: p?.lat,
    lng: p?.lng,
    accuracy: p?.accuracy,
  });
  return r.success && r.data.lat !== null && r.data.lng !== null
    ? r.data
    : null;
}

/** "I'm on the way": opens sharing for a confirmed visit (with the first position when the phone gave one). */
export async function startTrip(
  booking: string,
  p: Position,
): Promise<{ ok: boolean; error?: string }> {
  if (!id.safeParse(booking).success) return { ok: false };
  const { client } = await requireAccount();
  const at = clean(p);
  const { error } = await client.rpc("start_trip", {
    p_booking: booking,
    p_lat: at?.lat ?? null,
    p_lng: at?.lng ?? null,
    p_accuracy: at?.accuracy ?? null,
  });
  if (error)
    return {
      ok: false,
      error:
        featureOffMessage(error.message) ??
        (error.message.startsWith("You can share")
          ? error.message
          : "Sharing could not start. Check your connection and try again."),
    };
  return { ok: true };
}

/** Sends the latest position. Returns false once sharing has ended, so the phone stops. */
export async function shareTripPosition(
  booking: string,
  p: Position,
): Promise<boolean> {
  const at = clean(p);
  if (!id.safeParse(booking).success || !at) return true;
  const { client } = await requireAccount();
  const { data, error } = await client.rpc("share_trip_position", {
    p_booking: booking,
    p_lat: at.lat,
    p_lng: at.lng,
    p_accuracy: at.accuracy,
  });
  if (error) throw new Error("Position not sent");
  return (data as unknown) === true;
}

export async function stopTrip(booking: string): Promise<void> {
  if (!id.safeParse(booking).success) return;
  const { client } = await requireAccount();
  await client.rpc("stop_trip", { p_booking: booking });
}

/** The trip as the signed-in person may see it. Throws so the map can show it is reconnecting. */
export async function loadTrip(booking: string): Promise<Trip> {
  if (!id.safeParse(booking).success) throw new Error("Not available");
  const { client } = await requireAccount();
  const { data, error } = await client.rpc("trip_for", { p_booking: booking });
  const row = (Array.isArray(data) ? data[0] : data) as
    Record<string, unknown> | undefined;
  if (error || !row) throw new Error("Trip could not be loaded");
  const num = (v: unknown) => (typeof v === "number" ? v : null);
  const time = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
  return {
    active: row.active === true,
    startedAt: time(row.started_at),
    lat: num(row.lat),
    lng: num(row.lng),
    accuracy: num(row.accuracy_m),
    locatedAt: time(row.located_at),
    homeLat: num(row.home_lat),
    homeLng: num(row.home_lng),
  };
}
