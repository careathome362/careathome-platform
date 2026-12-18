import { featureOffMessage } from "../../lib/brand";
import { z } from "zod";
import { bookingSchema } from "../bookings/validation";
import type { Band } from "./price";

/** The booking wizard's fields for an open request; the price is in minor units (Rs 1 = 100). */
export const openRequestSchema = bookingSchema.omit({ provider: true }).extend({
  price: z.coerce.number().int().positive(),
});

export const patientReasons = [
  "plans_changed",
  "found_other_care",
  "hospitalised",
  "price_or_payment",
  "other",
] as const;
export const providerReasons = [
  "emergency",
  "illness",
  "transport",
  "unsafe_location",
  "schedule_conflict",
  "other",
] as const;

const rupees = (minor: number) => "Rs " + (minor / 100).toLocaleString("en-US");

/** Plain words for a refusal from post_open_request / repost_request (migration 032). */
export function openRequestError(
  message: string,
  band: Band,
  minNoticeMinutes = 120,
): string {
  const off = featureOffMessage(message);
  if (off) return off;
  if (message === "Price outside the allowed range")
    return `Choose a price between ${rupees(band.min)} and ${rupees(band.max)}.`;
  if (message === "Visit too soon for offers") {
    const hours = minNoticeMinutes / 60;
    return `Choose a time at least ${hours} hour${hours === 1 ? "" : "s"} from now, so professionals have time to respond.`;
  }
  if (message === "Too many open requests")
    return "You already have 3 open requests. Choose an offer or cancel one first.";
  if (message === "You already have an open request at this time")
    return "You already have an open request at this time. Choose an offer there or cancel it first.";
  if (
    message ===
    "You have made many visit requests today. Try again tomorrow or contact support"
  )
    return message;
  return "We could not post your request. Your details are still here; please try again, or ask your care team.";
}
