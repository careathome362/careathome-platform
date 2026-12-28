"use server";
import { featureOffMessage } from "@/lib/brand";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAccount } from "@/modules/accounts/session";
import {
  bookingSchema,
  visitInstant,
  visitTimeError,
  type BookingFormState,
} from "./validation";
import { genderMismatch } from "./gender";
import {
  saveSuppliesPreference,
  saveVisitContact,
} from "@/modules/supplies/preference";
import { scheduleEmailDelivery } from "@/modules/notifications/schedule";
export async function requestBooking(
  _previous: BookingFormState,
  form: FormData,
): Promise<BookingFormState> {
  const { client, profile } = await requireAccount();
  if (profile.role !== "patient")
    redirect("/dashboard?message=Only%20patients%20can%20request%20visits.");
  const parsed = bookingSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return {
      error:
        "Check the service, date, area and address before sending your request.",
    };
  const v = parsed.data;
  const { data: settings, error: settingsError } = await client
    .from("settings")
    .select("timezone,decision_lead_hours")
    .single();
  if (settingsError || !settings)
    return {
      error:
        "We could not check the visit settings. Your details are still here; please try again.",
    };
  const timeError = visitTimeError(v.start, settings.timezone);
  if (timeError) return { error: timeError };
  const start = visitInstant(v.start, settings.timezone)!;
  const { data: id, error } = await client.rpc("request_booking", {
    p_service: v.service,
    p_start: start.toISOString(),
    p_address: v.address,
    p_area: v.area,
    p_request_key: v.requestKey,
    p_provider: v.provider || null,
    p_gender: v.gender || null,
    ...(v.lat !== null && v.lng !== null ? { p_lat: v.lat, p_lng: v.lng } : {}),
  });
  if (error?.message === genderMismatch)
    return {
      error:
        "This professional doesn't match the gender you asked for. Choose another professional or let the care team choose.",
    };
  if (error?.message === "Professional unavailable")
    return {
      error:
        "This professional isn't available at that time. Choose another time or professional, or let the care team choose.",
    };
  if (error?.message === "Visit too soon for a decision")
    return {
      error: `This visit is too soon for a professional to respond. Choose a time at least ${Number(settings.decision_lead_hours) + 1} hours from now.`,
    };
  if (featureOffMessage(error?.message))
    return { error: featureOffMessage(error?.message)! };
  if (
    error?.message ===
    "You have made many visit requests today. Try again tomorrow or contact support"
  )
    return { error: error.message };
  if (error || !id)
    return {
      error:
        "We could not save your request. Your details are still here. Check that the service is available and try again, or contact your care team.",
    };
  await saveSuppliesPreference(client, String(id), form);
  await saveVisitContact(client, String(id), form);
  scheduleEmailDelivery();
  revalidatePath("/dashboard", "layout");
  const message = v.provider
    ? "Request sent. We'll let you know as soon as the professional responds."
    : "Request saved. Your care team will find a professional for you.";
  redirect(
    "/dashboard/bookings/" +
      id +
      "?booked=1&message=" +
      encodeURIComponent(message),
  );
}
export async function updateProfile(form: FormData) {
  const { client } = await requireAccount();
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(100),
      address: z.string().max(500),
      area: z.string().max(100),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success)
    redirect("/dashboard?message=Check%20your%20profile%20fields.");
  const { error } = await client.rpc("update_patient_profile", {
    p_name: parsed.data.name,
    p_address: parsed.data.address,
    p_area: parsed.data.area,
  });
  revalidatePath("/dashboard");
  redirect(
    "/dashboard?message=" +
      encodeURIComponent(
        error ? "Profile could not be saved." : "Profile saved.",
      ),
  );
}
