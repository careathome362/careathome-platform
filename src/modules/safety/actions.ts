"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAccount } from "@/modules/accounts/session";
import type { EmergencyContact } from "@/modules/care/types";
import {
  latitudeField,
  longitudeField,
  accuracyField,
  type Position,
} from "./location";

export type SosResult =
  | { ok: true; at: string; contacts: EmergencyContact[] }
  | { ok: false; error: string };

const windowMessage =
  "SOS is available from 1 hour before to 2 hours after the visit";

/** Sends the SOS, then returns the contacts the sender may now call. Never fails over the position. */
export async function raiseSos(
  booking: string,
  position: Position | null,
): Promise<SosResult> {
  const parsed = z
    .object({ booking: z.uuid(), lat: latitudeField, lng: longitudeField })
    .safeParse({ booking, lat: position?.lat, lng: position?.lng });
  if (!parsed.success)
    return {
      ok: false,
      error: "We could not send the alert. Call Rescue 1122 or Police 15 now.",
    };
  const { client } = await requireAccount();
  const { error } = await client.rpc("raise_sos", {
    p_booking: parsed.data.booking,
    p_lat: parsed.data.lat,
    p_lng: parsed.data.lng,
  });
  if (error)
    return {
      ok: false,
      error:
        error.message === windowMessage
          ? `${windowMessage}. In an emergency, call Rescue 1122 or Police 15.`
          : "We could not send the alert. Call Rescue 1122 or Police 15 now.",
    };
  const { data } = await client.rpc("emergency_contacts_for", {
    p_booking: parsed.data.booking,
  });
  revalidatePath("/dashboard", "layout");
  return {
    ok: true,
    at: new Date().toISOString(),
    contacts: (Array.isArray(data) ? data : []) as EmergencyContact[],
  };
}

/** Saves the patient's home spot from the phone's position. */
export async function saveHomeLocation(
  position: Position | null,
): Promise<{ error?: string }> {
  const parsed = z
    .object({
      lat: latitudeField,
      lng: longitudeField,
      accuracy: accuracyField,
    })
    .safeParse({
      lat: position?.lat,
      lng: position?.lng,
      accuracy: position?.accuracy,
    });
  if (!parsed.success || parsed.data.lat === null || parsed.data.lng === null)
    return {
      error:
        "We couldn't read your location. Allow location for CareAtHome in your browser, then try again from home.",
    };
  const { client } = await requireAccount();
  const { error } = await client.rpc("save_home_location", {
    p_lat: parsed.data.lat,
    p_lng: parsed.data.lng,
    p_accuracy: parsed.data.accuracy,
  });
  if (error)
    return { error: "We could not save your home location. Please try again." };
  revalidatePath("/dashboard", "layout");
  return {};
}

export async function clearHomeLocation(): Promise<{ error?: string }> {
  const { client } = await requireAccount();
  const { error } = await client.rpc("clear_home_location", {});
  if (error)
    return {
      error: "We could not remove your home location. Please try again.",
    };
  revalidatePath("/dashboard", "layout");
  return {};
}
