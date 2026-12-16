"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAccount } from "@/modules/accounts/session";
import { safeError } from "@/modules/care/action-errors";
import { demoMethods } from "./methods";
import { paymentMode } from "./safepay";

/** Starts an online payment and opens the demo checkout for it. */
export async function startPayment(form: FormData) {
  const { client, profile } = await requireAccount();
  const allowed = demoMethods(paymentMode());
  const parsed = z
    .object({ booking: z.uuid(), method: z.string() })
    .safeParse(Object.fromEntries(form));
  if (
    !parsed.success ||
    profile.role !== "patient" ||
    !allowed.includes(parsed.data.method as (typeof allowed)[number])
  )
    redirect("/dashboard/payments");
  const { data, error } = await client.rpc("start_payment", {
    p_booking: parsed.data.booking,
    p_method: parsed.data.method,
  });
  if (error || !data)
    redirect(
      `/dashboard/bookings/${parsed.data.booking}?error=` +
        encodeURIComponent(safeError(error?.message ?? "")),
    );
  redirect(`/dashboard/payments/demo/${data}`);
}

/** The demo checkout's answer, exactly as a provider's callback would report it. */
export async function finishDemoPayment(form: FormData) {
  const { client, profile } = await requireAccount();
  const parsed = z
    .object({
      payment: z.uuid(),
      booking: z.uuid(),
      approved: z.enum(["true", "false"]),
    })
    .safeParse(Object.fromEntries(form));
  if (
    !parsed.success ||
    profile.role !== "patient" ||
    paymentMode() === "safepay_live"
  )
    redirect("/dashboard/payments");
  const approved = parsed.data.approved === "true";
  const { error } = await client.rpc("finish_demo_payment", {
    p_payment: parsed.data.payment,
    p_approved: approved,
  });
  revalidatePath("/dashboard", "layout");
  const back = `/dashboard/bookings/${parsed.data.booking}`;
  if (error)
    redirect(back + "?error=" + encodeURIComponent(safeError(error.message)));
  redirect(
    back +
      "?message=" +
      encodeURIComponent(
        approved
          ? "Payment received. Your receipt is ready."
          : "Payment declined. You can try again.",
      ),
  );
}
