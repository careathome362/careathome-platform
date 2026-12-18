"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath, updateTag } from "next/cache";
import { brandTag } from "@/lib/brand-server";
import { randomBytes, createHash } from "node:crypto";
import { requireAccount } from "@/modules/accounts/session";
import { getSummaryAdapter } from "@/modules/reports/adapter";
import {
  AI_ADAPTER,
  aiSummaryEnabled,
  writeAiSummary,
} from "@/modules/reports/ai-summary";
import type { RecordEntry } from "./types";
import { definitions } from "./action-definitions";
import { safeError } from "./action-errors";
import { declineReason } from "@/modules/bookings/decline";
import { securitySession } from "@/modules/accounts/security";
import { consumeOtp, securityNotice } from "@/modules/accounts/otp";
import { scheduleEmailDelivery } from "@/modules/notifications/schedule";
function back(form: FormData, fallback: string) {
  const path = String(form.get("return_to") ?? "");
  return /^\/dashboard\/((bookings|courses|concerns|providers)\/[a-f0-9-]{36}|[a-z]+)(\?tab=[a-z-]+)?(#[a-z-]+)?$/.test(
    path,
  )
    ? path
    : "/dashboard/" + fallback;
}
/**
 * Redirects to a return address built as `back + "?message=..."`, where back may carry its own `?tab=`
 * and `#anchor`: the anchor moves to the end and a second "?" becomes "&".
 */
function go(url: string): never {
  const anchor = /#[a-z-]+(?=\?|$)/.exec(url)?.[0] ?? "";
  const rest = anchor ? url.replace(anchor, "") : url;
  const first = rest.indexOf("?");
  const fixed =
    first < 0
      ? rest
      : rest.slice(0, first + 1) + rest.slice(first + 1).replace(/\?/g, "&");
  redirect(fixed + anchor);
}
export async function careAction(form: FormData) {
  const { client, user } = await requireAccount();
  const op = String(form.get("op"));
  const definition = Object.hasOwn(definitions, op)
    ? definitions[op]
    : undefined;
  if (!definition) go("/dashboard");
  const values: Record<string, unknown> = Object.fromEntries(form);
  if (op === "provider") {
    values.p_areas = String(form.get("p_areas") ?? "")
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
    values.p_services = form.getAll("p_services");
  }
  if (op === "decline" || op === "decline_course") {
    values.p_reason = declineReason(
      String(form.get("reason_choice") ?? ""),
      String(form.get("reason_note") ?? ""),
    );
    if (!values.p_reason)
      go(
        back(form, definition.tab) +
          "?error=" +
          encodeURIComponent(
            "Choose a reason for declining, and add a note when you pick Other.",
          ),
      );
  }
  // A commission change starts at midnight of the chosen day, or at once when no day is chosen.
  if (op === "commission") {
    const day = String(values.p_starts_at ?? "");
    values.p_starts_at = /^\d{4}-\d{2}-\d{2}$/.test(day)
      ? day + "T00:00"
      : null;
  }
  for (const name of ["p_start", "p_end", "p_starts_at"]) {
    if (
      typeof values[name] === "string" &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(values[name] as string)
    ) {
      const { data: settings } = await client
        .from("settings")
        .select("timezone")
        .single();
      const offset =
        settings?.timezone === "UTC"
          ? "Z"
          : settings?.timezone === "Asia/Dubai"
            ? "+04:00"
            : "+05:00";
      values[name] = new Date(values[name] + ":00" + offset).toISOString();
    }
  }
  const destination = back(form, definition.tab);
  if (op === "report") {
    try {
      getSummaryAdapter();
    } catch {
      go(
        destination +
          "?error=The%20configured%20summary%20adapter%20is%20unavailable.%20Your%20original%20records%20are%20unchanged.",
      );
    }
  }
  const parsed = definition.schema.safeParse(values);
  if (!parsed.success)
    go(
      destination +
        "?error=" +
        encodeURIComponent(
          parsed.error.issues[0]?.message ?? "Check the form.",
        ),
    );
  if (
    op === "settings" ||
    op === "account" ||
    op === "account-role" ||
    op === "request-policy" ||
    op === "commission" ||
    op === "owner-account"
  ) {
    let denied = false;
    try {
      const session = await securitySession(
        String(form.get("current_password") ?? ""),
        true,
      );
      await consumeOtp(form, session.user.email, op, session.session.id);
    } catch {
      denied = true;
    }
    if (denied)
      go(
        destination +
          "?error=Verify%20your%20password%2C%20authenticator%20and%20email%20code%20for%20these%20exact%20changes.",
      );
  }
  const args = { ...(parsed.data as Record<string, unknown>) };
  const result = await client.rpc(definition.rpc, args);
  const { data } = result;
  const { error } = result;
  revalidatePath("/dashboard", "layout");
  // Brand, feature and logo changes show on every page at once.
  if (op.startsWith("brand")) {
    updateTag(brandTag);
    revalidatePath("/", "layout");
  }
  revalidatePath("/providers");
  revalidatePath("/services");
  if (error)
    go(destination + "?error=" + encodeURIComponent(safeError(error.message)));
  scheduleEmailDelivery();
  if (op === "owner-account")
    await securityNotice(
      user.email,
      "CareAtHome's payment accounts (where professionals send commission) were changed.",
    );
  if (op === "settings" || op === "account" || op === "account-role")
    await securityNotice(
      user.email,
      "Administrator security settings or account access were changed.",
    );
  if (op === "report") {
    let note = "Report created. Review the source records before exporting.";
    // Optional AI summary (FR-056): on any failure the labelled template summary and the records stay (FR-063).
    if (aiSummaryEnabled() && typeof data === "string") {
      const [{ data: made }, { data: zone }] = await Promise.all([
        client
          .from("reports")
          .select("source_records,period_start,period_end")
          .eq("id", data)
          .single(),
        client.from("settings").select("timezone").single(),
      ]);
      const ai = made
        ? await writeAiSummary(
            (made.source_records ?? []) as RecordEntry[],
            { from: String(made.period_start), to: String(made.period_end) },
            zone?.timezone ?? "Asia/Karachi",
          )
        : ({ ok: false, reason: "missing" } as const);
      const saved = ai.ok
        ? !(
            await client.rpc("set_ai_summary", {
              p_report: data,
              p_summary: ai.text,
              p_model: AI_ADAPTER,
            })
          ).error
        : false;
      note = saved
        ? "Report created with an AI-written summary. Check it against the source records before exporting."
        : "The AI summary could not be written, so the standard summary is shown. Your records are unchanged.";
    }
    go(
      "/dashboard/reports?report=" +
        data +
        "&message=" +
        encodeURIComponent(note),
    );
  }
  go(
    destination +
      "?message=" +
      encodeURIComponent(
        op === "cash"
          ? "Cash payment recorded. The patient's receipt is ready."
          : op === "payout"
            ? "Payout recorded. The professional has been notified."
            : op === "refund"
              ? "Payment refunded. The patient has been notified."
              : op.startsWith("brand")
                ? "Saved. The change is live on every page."
                : "Changes saved successfully.",
      ),
  );
}
export async function createShare(
  _previous: { url?: string; error?: string },
  form: FormData,
): Promise<{ url?: string; error?: string }> {
  const { client } = await requireAccount();
  const parsed = z
    .object({ report: z.uuid(), days: z.coerce.number().int().min(1).max(30) })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return { error: "Choose a report and an expiry between 1 and 30 days." };
  const token = randomBytes(32).toString("hex");
  const { error } = await client.rpc("share_report", {
    p_report: parsed.data.report,
    p_hash: createHash("sha256").update(token).digest("hex"),
    p_expiry: new Date(Date.now() + parsed.data.days * 86400000).toISOString(),
  });
  if (error) return { error: "Review your own report before sharing." };
  revalidatePath("/dashboard/reports");
  return {
    url:
      (process.env.APP_ORIGIN ?? "http://127.0.0.1:3000") + "/share#" + token,
  };
}
