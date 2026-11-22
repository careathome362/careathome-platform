import { z } from "zod";
import { genderPreferenceSchema } from "../bookings/gender";
import { latitudeField, longitudeField } from "../safety/location";

/** The care course request form: a weekly schedule of 2 – 12 visits on 1 – 3 weekdays. */
export const courseSchema = z.object({
  service: z.uuid(),
  start: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  weekdays: z
    .array(z.coerce.number().int().min(1).max(7))
    .min(1)
    .max(3)
    .transform((days) => [...new Set(days)].sort((a, b) => a - b)),
  visits: z.coerce.number().int().min(2).max(12),
  address: z.string().trim().min(5).max(500),
  area: z.string().trim().min(2).max(100),
  requestKey: z.uuid(),
  provider: z.union([z.uuid(), z.literal("")]).default(""),
  gender: genderPreferenceSchema,
  lat: latitudeField,
  lng: longitudeField,
});
