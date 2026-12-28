import { normalizePhone } from "@/lib/phone";
import type { requireAccount } from "@/modules/accounts/session";

type Client = Awaited<ReturnType<typeof requireAccount>>["client"];

/**
 * Saves "I have my own supplies" and the note from the booking form on the new visit. Optional extra
 * information: the request is already saved, so a failure here does not undo it.
 */
export async function saveSuppliesPreference(
  client: Client,
  booking: string,
  form: FormData,
) {
  const own = form.get("own_supplies") === "on";
  const raw = form.get("supplies_note");
  const note = typeof raw === "string" ? raw.trim().slice(0, 300) : "";
  if (!own && !note) return;
  await client.rpc("set_supplies_preference", {
    p_booking: booking,
    p_own: own,
    p_note: note || null,
  });
}

/**
 * The optional "Contact number for this visit" from the booking form (migration 061). Empty means the
 * account's own number. A bad number is skipped: the request is already saved.
 */
export async function saveVisitContact(
  client: Client,
  booking: string,
  form: FormData,
) {
  const raw = form.get("contact_phone");
  if (typeof raw !== "string" || !raw.trim()) return;
  const phone = normalizePhone(raw);
  if (!phone) return;
  await client.rpc("set_visit_contact", { p_booking: booking, p_phone: phone });
}
