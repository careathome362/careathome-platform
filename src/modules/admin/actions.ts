"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAccount } from "@/modules/accounts/session";
import { deleteAuthorisedObjects } from "@/lib/database/storage";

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

/** Carries out a pending erasure request, then deletes the person's stored documents. */
export async function completeErasure(form: FormData) {
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) to("/dashboard/privacy", "error", "Choose a request.");
  const { client, profile } = await requireAccount();
  if (profile.role !== "admin") redirect("/dashboard");
  const { data, error } = await client.rpc("admin_complete_erasure", {
    p_id: id.data,
  });
  if (error)
    to(
      "/dashboard/privacy",
      "error",
      /not waiting|closed first/.test(error.message)
        ? error.message + "."
        : "The deletion could not be carried out.",
    );
  const failed = await deleteAuthorisedObjects(
    "credentials",
    Array.isArray(data) ? (data as unknown as string[]) : [],
  );
  to(
    "/dashboard/privacy",
    failed ? "error" : "message",
    failed
      ? `Personal details deleted, but ${failed} stored document(s) could not be removed. Remove them from storage by hand.`
      : "Personal details deleted. Records the law requires are kept without the name.",
  );
}

/** Refuses a pending erasure request with a reason the person can be told. */
export async function refuseErasure(form: FormData) {
  const parsed = z
    .object({ id: z.uuid(), note: z.string().trim().min(5).max(500) })
    .safeParse({ id: form.get("id"), note: form.get("note") });
  if (!parsed.success)
    to(
      "/dashboard/privacy",
      "error",
      "Give the reason in 5 to 500 characters.",
    );
  const { client, profile } = await requireAccount();
  if (profile.role !== "admin") redirect("/dashboard");
  const { error } = await client.rpc("admin_refuse_erasure", {
    p_id: parsed.data!.id,
    p_note: parsed.data!.note,
  });
  if (error)
    to("/dashboard/privacy", "error", "That request could not be updated.");
  to(
    "/dashboard/privacy",
    "message",
    "Request refused. The reason is recorded.",
  );
}
