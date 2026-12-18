"use server";
import { featureOffMessage } from "@/lib/brand";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAccount } from "@/modules/accounts/session";
import {
  visitInstant,
  visitTimeError,
  type BookingFormState,
} from "@/modules/bookings/validation";
import { courseSchema } from "./validation";
import { genderMismatch } from "@/modules/bookings/gender";
import { scheduleMessages } from "./schedule-messages";

/** Sends a whole care course: every visit is created together and decided together. */
export async function requestCourse(
  _previous: BookingFormState,
  form: FormData,
): Promise<BookingFormState> {
  const { client, profile } = await requireAccount();
  if (profile.role !== "patient")
    redirect(
      "/dashboard?message=Only%20patients%20can%20request%20care%20courses.",
    );
  const parsed = courseSchema.safeParse({
    ...Object.fromEntries(form),
    weekdays: form.getAll("weekdays"),
  });
  if (!parsed.success)
    return {
      error:
        "Check the service, number of visits, weekdays, area and address before sending your course request.",
    };
  const v = parsed.data;
  const { data: settings } = await client
    .from("settings")
    .select("timezone,decision_lead_hours")
    .single();
  if (!settings)
    return {
      error:
        "We could not check the visit settings. Your details are still here; please try again.",
    };
  const timeError = visitTimeError(v.start, settings.timezone);
  if (timeError) return { error: timeError };
  const start = visitInstant(v.start, settings.timezone)!;
  const { data: id, error } = await client.rpc("request_course", {
    p_service: v.service,
    p_first_start: start.toISOString(),
    p_weekdays: v.weekdays,
    p_visits: v.visits,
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
        "This professional isn't free on every date of the course. Change the schedule, choose another professional, or let the care team choose.",
    };
  if (error?.message === "Visit too soon for a decision")
    return {
      error: `The first visit is too soon for a professional to respond. Choose a time at least ${Number(settings.decision_lead_hours) + 1} hours from now.`,
    };
  if (featureOffMessage(error?.message))
    return { error: featureOffMessage(error?.message)! };
  if (error && scheduleMessages.includes(error.message))
    return { error: error.message };
  if (error || !id)
    return {
      error:
        "We could not save your course request. Your details are still here. Try again, or contact your care team.",
    };
  revalidatePath("/dashboard", "layout");
  const message = v.provider
    ? "Course request sent. We'll let you know as soon as the professional responds."
    : "Course request saved. Your care team will find a professional for you.";
  redirect(
    "/dashboard/courses/" + id + "?message=" + encodeURIComponent(message),
  );
}
