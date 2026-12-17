"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAccount } from "@/modules/accounts/session";

const to = (path: string, key: "message" | "error", text: string) =>
  redirect(
    path +
      (path.includes("?") ? "&" : "?") +
      key +
      "=" +
      encodeURIComponent(text),
  );

/** Administrators set one status on the selected support conversations. */
export async function bulkSupportStatus(form: FormData) {
  const parsed = z
    .object({
      ids: z.array(z.uuid()).min(1).max(100),
      status: z.enum(["Open", "In review", "Resolved"]),
    })
    .safeParse({ ids: form.getAll("ids"), status: form.get("status") });
  if (!parsed.success)
    to(
      "/dashboard/support",
      "error",
      "Choose at least one conversation and a status.",
    );
  const { client, profile } = await requireAccount();
  if (profile.role !== "admin") redirect("/dashboard");
  const { data, error } = await client.rpc("admin_bulk_support_status", {
    p_ids: parsed.data!.ids,
    p_status: parsed.data!.status,
  });
  if (error)
    to(
      "/dashboard/support",
      "error",
      "Those conversations could not be updated.",
    );
  const count = Number(data ?? 0);
  to(
    "/dashboard/support",
    "message",
    count === 1
      ? `1 conversation marked ${parsed.data!.status}.`
      : `${count} conversations marked ${parsed.data!.status}.`,
  );
}

/** Marks every unread notification of the signed-in person as read. */
export async function markAllNotificationsRead() {
  const { client } = await requireAccount();
  const { error } = await client.rpc("mark_all_notifications_read", {});
  if (error)
    to(
      "/dashboard/notifications",
      "error",
      "That could not be saved. Please try again.",
    );
  to(
    "/dashboard/notifications",
    "message",
    "All notifications are marked as read.",
  );
}
