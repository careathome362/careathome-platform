"use server";
import { featureOffMessage } from "@/lib/brand";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAccount } from "@/modules/accounts/session";

const back = (key: "message" | "error", text: string) =>
  redirect("/dashboard/progress?" + key + "=" + encodeURIComponent(text));

/** Saves (or replaces) today's "how do you feel" check-in. */
export async function saveWellbeing(form: FormData) {
  const parsed = z
    .object({
      score: z.coerce.number().int().min(1).max(5),
      note: z.string().trim().max(280).default(""),
    })
    .safeParse({ score: form.get("score"), note: form.get("note") ?? "" });
  if (!parsed.success) back("error", "Choose how you feel today.");
  const { client, profile } = await requireAccount();
  if (profile.role !== "patient") redirect("/dashboard");
  const { error } = await client.rpc("save_wellbeing", {
    p_score: parsed.data!.score,
    p_note: parsed.data!.note,
  });
  if (error)
    back(
      "error",
      featureOffMessage(error.message) ??
        "That could not be saved. Please try again.",
    );
  back("message", "Saved. Thank you for checking in.");
}

/** Turns sharing with the professionals of nearby visits on or off. */
export async function setWellbeingSharing(form: FormData) {
  const share = form.get("share") === "true";
  const { client, profile } = await requireAccount();
  if (profile.role !== "patient") redirect("/dashboard");
  const { error } = await client.rpc("set_wellbeing_sharing", {
    p_share: share,
  });
  if (error) back("error", "That could not be saved. Please try again.");
  back(
    "message",
    share
      ? "Your professionals can now see your recent check-ins."
      : "Your check-ins are private again.",
  );
}

/** Deletes every check-in of the patient. */
export async function clearWellbeing() {
  const { client, profile } = await requireAccount();
  if (profile.role !== "patient") redirect("/dashboard");
  const { error } = await client.rpc("clear_wellbeing", {});
  if (error) back("error", "That could not be saved. Please try again.");
  back("message", "All your check-ins were deleted.");
}
