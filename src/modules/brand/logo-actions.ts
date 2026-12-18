"use server";
import { redirect } from "next/navigation";
import { revalidatePath, updateTag } from "next/cache";
import { requireAccount } from "@/modules/accounts/session";
import { brandTag } from "@/lib/brand-server";
import { normaliseLogo } from "./logo";

const MAX_UPLOAD = 2 * 1024 * 1024;

function done(kind: "message" | "error", text: string): never {
  redirect(
    "/dashboard/brand?" + kind + "=" + encodeURIComponent(text) + "#logo",
  );
}

/** Administrators: replace the service's logo everywhere (site, workspace, installed app, emails). */
export async function saveBrandLogo(form: FormData) {
  const { client, profile } = await requireAccount();
  if (profile.role !== "admin")
    done("error", "Only administrators can change the logo.");
  const file = form.get("logo");
  if (!(file instanceof File) || file.size < 1)
    done("error", "Choose a logo file first.");
  if (file.size > MAX_UPLOAD) done("error", "Choose a logo up to 2 MB.");
  const png = await normaliseLogo(Buffer.from(await file.arrayBuffer()));
  if (!png)
    done(
      "error",
      "Choose a PNG, JPEG, WebP or SVG logo at least 64 pixels wide.",
    );
  const { error } = await client.rpc("set_brand_logo", {
    p_image: png.toString("base64"),
  });
  if (error) done("error", "The logo could not be saved. Please try again.");
  updateTag(brandTag);
  revalidatePath("/", "layout");
  done("message", "The new logo is live on every page.");
}
