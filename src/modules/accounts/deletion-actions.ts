"use server";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { authenticationPool } from "@/lib/database/auth-server";
import { sendAccountMail, canDeliverAccountEmail } from "./email";

const sent =
  "If an account uses that address, we have emailed a link to delete it. The link works for 30 minutes.";
const to = (path: string, key: "message" | "error", text: string) =>
  redirect(
    path +
      (path.includes("?") ? "&" : "?") +
      key +
      "=" +
      encodeURIComponent(text),
  );

/** Per-network limit for the public form: 5 requests a minute (same table as sign-in limits). */
async function allowedFromThisNetwork() {
  const h = await headers();
  const ip = process.env.VERCEL
    ? (h.get("x-vercel-forwarded-for") ?? "unknown")
    : "local";
  const key = createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "")
    .update("delete-account:" + ip)
    .digest("hex");
  const { rows } = await authenticationPool().query<{ attempts: number }>(
    `insert into private.auth_attempts(key_hash) values($1)
     on conflict(key_hash) do update set
      attempts=case when auth_attempts.window_started < now()-interval '60 seconds' then 1 else auth_attempts.attempts+1 end,
      window_started=case when auth_attempts.window_started < now()-interval '60 seconds' then now() else auth_attempts.window_started end
     returning attempts`,
    [key],
  );
  return rows[0].attempts <= 5;
}

/** Public form: emails a one-time deletion link. Answers the same whether or not the address has an account. */
export async function requestDeletionLink(form: FormData) {
  const email = z
    .email()
    .max(254)
    .safeParse(
      String(form.get("email") ?? "")
        .trim()
        .toLowerCase(),
    );
  if (!email.success)
    to("/delete-account", "error", "Enter a valid email address.");
  if (!(await allowedFromThisNetwork()))
    to(
      "/delete-account",
      "error",
      "Too many requests. Wait a minute and try again.",
    );
  const token = randomBytes(32).toString("base64url");
  const hash = createHash("sha256").update(token).digest("hex");
  try {
    const { rows } = await authenticationPool().query<{ ok: boolean }>(
      "select private.request_deletion_link($1,$2) as ok",
      [email.data, hash],
    );
    if (rows[0].ok && canDeliverAccountEmail(email.data!)) {
      const origin = process.env.APP_ORIGIN ?? "http://localhost:3000";
      // The token travels in the fragment, so it never reaches server logs or other sites.
      const url = `${origin}/delete-account/confirm#${token}`;
      await sendAccountMail(authenticationPool(), {
        to: email.data!,
        subject: "Delete your CareAtHome account",
        text: `Someone asked to delete the CareAtHome account for this address. If it was you, open this link within 30 minutes and confirm:\n${url}\nIf it was not you, ignore this email; nothing will change.`,
        url,
      });
    }
  } catch {
    console.error("Deletion link request failed.");
  }
  to("/delete-account", "message", sent);
}

/** Confirms a deletion link (POST, so email scanners that open links cannot delete anything). */
export async function confirmDeletion(form: FormData) {
  const token = String(form.get("token") ?? "");
  if (!/^[A-Za-z0-9_-]{43}$/.test(token))
    to(
      "/delete-account",
      "error",
      "That link is not valid. Ask for a new one.",
    );
  const hash = createHash("sha256").update(token).digest("hex");
  const { rows } = await authenticationPool().query<{ r: string }>(
    "select private.confirm_deletion_link($1) as r",
    [hash],
  );
  const result = rows[0]?.r;
  if (result === "active_bookings")
    to(
      "/delete-account",
      "error",
      "This account still has visits that are not finished or cancelled. Cancel them (or let them finish) first, then open the link in your email again.",
    );
  if (result !== "done")
    to(
      "/delete-account",
      "error",
      "That link has expired or was already used. Ask for a new one.",
    );
  redirect("/delete-account/done");
}
