"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAccount } from "@/modules/accounts/session";
import { normaliseProof } from "./proof";

const MAX_UPLOAD = 5 * 1024 * 1024;
// Database messages that are safe to show as they are.
const shown = [
  "Choose the visits you are paying for",
  "Choose the CareAtHome account you paid into",
  "Enter the transaction ID from your payment",
  "This transaction ID was already used",
  "Some of these visits are not waiting for payment",
];

function done(kind: "message" | "error", text: string): never {
  redirect("/dashboard/commission?" + kind + "=" + encodeURIComponent(text));
}

/** "I've paid the commission": the chosen visits, the account paid into, the transaction ID and a screenshot. */
export async function submitCommission(form: FormData) {
  const { client, profile } = await requireAccount();
  if (profile.role !== "provider") done("error", "Not permitted.");
  const earnings = form.getAll("earning").map(String);
  if (!earnings.length || !earnings.every((e) => z.uuid().safeParse(e).success))
    done("error", "Choose the visits you are paying for.");
  const account = String(form.get("account") ?? "");
  if (!z.uuid().safeParse(account).success)
    done("error", "Choose the CareAtHome account you paid into.");
  const reference = String(form.get("reference") ?? "").trim();
  const file = form.get("proof");
  if (!(file instanceof File) || file.size < 1)
    done("error", "Add a screenshot of your payment.");
  if (file.size > MAX_UPLOAD) done("error", "Choose a screenshot up to 5 MB.");
  // Check the picture before anything is saved, so a bad file never leaves a payment without proof.
  const webp = await normaliseProof(Buffer.from(await file.arrayBuffer()));
  if (!webp) done("error", "Choose a JPEG, PNG or WebP screenshot.");
  const { data, error } = await client.rpc("submit_commission", {
    p_earnings: earnings,
    p_account: account,
    p_reference: reference,
  });
  if (error || typeof data !== "string") {
    const message = error?.message ?? "";
    done(
      "error",
      shown.includes(message)
        ? message + "."
        : "Your payment could not be sent. Please try again.",
    );
  }
  const attached = await client.rpc("attach_commission_proof", {
    p_payment: data,
    p_image: webp.toString("base64"),
  });
  revalidatePath("/dashboard", "layout");
  if (attached.error)
    done(
      "error",
      "Your payment was sent, but the screenshot could not be saved. Contact support with your transaction ID.",
    );
  done(
    "message",
    "Payment sent for checking. You will be notified when it is approved.",
  );
}
