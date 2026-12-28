"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAccount } from "@/modules/accounts/session";
import {
  saveSuppliesPreference,
  saveVisitContact,
} from "@/modules/supplies/preference";
import { scheduleEmailDelivery } from "@/modules/notifications/schedule";
import {
  visitInstant,
  visitTimeError,
  type BookingFormState,
} from "../bookings/validation";
import { priceBand } from "./price";
import { openRequestError, openRequestSchema } from "./validation";

/** Posts an open request from the booking wizard; the database checks the band, notice and limits. */
export async function postOpenRequest(
  _previous: BookingFormState,
  form: FormData,
): Promise<BookingFormState> {
  const { client, profile } = await requireAccount();
  if (profile.role !== "patient")
    redirect("/dashboard?message=Only%20patients%20can%20request%20visits.");
  const parsed = openRequestSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return {
      error:
        "Check the service, date, area, address and price before posting your request.",
    };
  const v = parsed.data;
  const [{ data: settings }, { data: service }] = await Promise.all([
    client
      .from("settings")
      .select(
        "timezone,min_notice_minutes,price_band_min_percent,price_band_max_percent",
      )
      .single(),
    client.from("services").select("price_minor").eq("id", v.service).single(),
  ]);
  if (!settings || !service)
    return {
      error:
        "We could not check the visit settings. Your details are still here; please try again.",
    };
  const timeError = visitTimeError(v.start, settings.timezone);
  if (timeError) return { error: timeError };
  const { data: id, error } = await client.rpc("post_open_request", {
    p_service: v.service,
    p_start: visitInstant(v.start, settings.timezone)!.toISOString(),
    p_address: v.address,
    p_area: v.area,
    p_request_key: v.requestKey,
    p_price: v.price,
    p_gender: v.gender || null,
    ...(v.lat !== null && v.lng !== null ? { p_lat: v.lat, p_lng: v.lng } : {}),
  });
  if (error || !id) {
    const band = priceBand(
      Number(service.price_minor),
      Number(settings.price_band_min_percent),
      Number(settings.price_band_max_percent),
    );
    return {
      error: openRequestError(
        error?.message ?? "",
        band,
        Number(settings.min_notice_minutes),
      ),
    };
  }
  await saveSuppliesPreference(client, String(id), form);
  await saveVisitContact(client, String(id), form);
  scheduleEmailDelivery();
  revalidatePath("/dashboard", "layout");
  redirect(
    "/dashboard/bookings/" +
      id +
      "?message=" +
      encodeURIComponent(
        "Request posted. Offers usually arrive within minutes.",
      ),
  );
}
