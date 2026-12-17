"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAccount } from "@/modules/accounts/session";
import { normalisePhoto } from "./photo";

const MAX_UPLOAD = 5 * 1024 * 1024;

function done(kind: "message" | "error", text: string): never {
  redirect("/dashboard/profile?" + kind + "=" + encodeURIComponent(text));
}

export async function saveProfilePhoto(form: FormData) {
  const { client, profile } = await requireAccount();
  if (profile.role !== "provider")
    done("error", "Only care professionals can add a profile photo.");
  const file = form.get("photo");
  if (!(file instanceof File) || file.size < 1)
    done("error", "Choose a photo first.");
  if (file.size > MAX_UPLOAD) done("error", "Choose a photo up to 5 MB.");
  const webp = await normalisePhoto(Buffer.from(await file.arrayBuffer()));
  if (!webp) done("error", "Choose a JPEG, PNG or WebP photo.");
  const { error } = await client.rpc("save_profile_photo", {
    p_image: webp.toString("base64"),
  });
  if (error) done("error", "Your photo could not be saved. Please try again.");
  revalidatePath("/", "layout");
  done("message", "Your profile photo is saved.");
}

export async function removeProfilePhoto() {
  const { client } = await requireAccount();
  const { error } = await client.rpc("remove_profile_photo", {});
  if (error)
    done("error", "Your photo could not be removed. Please try again.");
  revalidatePath("/", "layout");
  done("message", "Your profile photo is removed.");
}
