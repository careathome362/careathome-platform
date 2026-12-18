"use server";
import { featureOffMessage } from "@/lib/brand";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAccount } from "@/modules/accounts/session";

// Database messages that are safe to show as they are.
const shown = [
  "Enter a valid email address",
  "Enter a name of 2 to 100 characters",
  "Choose what they can see",
  "You cannot invite yourself",
  "You can invite up to 5 family members",
  "This person is already invited",
  "This invitation is not for your account",
  "You have sent 10 invitations today. Try again tomorrow",
];
const back = (key: "message" | "error", text: string, patient?: string) =>
  redirect(
    "/dashboard/family?" +
      (patient ? "patient=" + patient + "&" : "") +
      key +
      "=" +
      encodeURIComponent(text),
  );
const failed = (message: string) =>
  back(
    "error",
    featureOffMessage(message) ??
      (shown.includes(message)
        ? message + "."
        : "That could not be saved. Please try again."),
  );
const level = z.enum(["updates", "care"]);
const id = z.uuid();

export async function inviteFamily(form: FormData) {
  const parsed = z
    .object({
      email: z.string().trim().max(254),
      name: z.string().trim().max(100),
      relationship: z.string().trim().max(50).default(""),
      level,
    })
    .safeParse({
      email: form.get("email"),
      name: form.get("name"),
      relationship: form.get("relationship") ?? "",
      level: form.get("level"),
    });
  if (!parsed.success) return back("error", "Check the details and try again.");
  const { client, profile } = await requireAccount();
  if (profile.role !== "patient") redirect("/dashboard");
  const { error } = await client.rpc("invite_family", {
    p_email: parsed.data.email,
    p_name: parsed.data.name,
    p_relationship: parsed.data.relationship,
    p_level: parsed.data.level,
  });
  if (error) return failed(error.message);
  back(
    "message",
    `Invitation saved. Ask ${parsed.data.name} to sign in to CareAtHome with ${parsed.data.email.toLowerCase()} and accept it under Family.`,
  );
}

export async function setFamilyLevel(form: FormData) {
  const link = id.safeParse(form.get("link"));
  const to = level.safeParse(form.get("level"));
  if (!link.success || !to.success)
    return back("error", "Choose what they can see.");
  const { client } = await requireAccount();
  const { error } = await client.rpc("set_family_level", {
    p_link: link.data,
    p_level: to.data,
  });
  if (error) return failed(error.message);
  back("message", "Access updated.");
}

export async function removeFamily(form: FormData) {
  const link = id.safeParse(form.get("link"));
  if (!link.success)
    return back("error", "That could not be saved. Please try again.");
  const { client } = await requireAccount();
  const { error } = await client.rpc("remove_family", { p_link: link.data });
  if (error) return failed(error.message);
  back("message", "Access removed. They can no longer see anything.");
}

export async function acceptFamily(form: FormData) {
  const link = id.safeParse(form.get("link"));
  if (!link.success)
    return back("error", "That could not be saved. Please try again.");
  const { client } = await requireAccount();
  const { error } = await client.rpc("accept_family", { p_link: link.data });
  if (error) return failed(error.message);
  back("message", "Invitation accepted.");
}
