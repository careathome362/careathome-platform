"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  applyGooglePhoto,
  authenticationHeaders,
  authenticationPool,
  getAuth,
  verifiedSession,
} from "@/lib/database/auth-server";
import { googleConfigured } from "@/lib/database/auth-options";
import { sendAccountMail } from "./email";
import { mayDisconnectGoogle } from "./sign-in-rules";

function back(key: "message" | "error", text: string): never {
  redirect(
    "/dashboard/settings?" + key + "=" + encodeURIComponent(text) + "#sign-in",
  );
}

/** Any signed-in person who passed every check, with their role. */
async function signedIn() {
  const session = await verifiedSession();
  if (!session) redirect("/auth");
  const role = await authenticationPool().query(
    "select role from public.profiles where id=$1",
    [session.user.id],
  );
  return { session, admin: role.rows[0]?.role === "admin" };
}

/** Patients and professionals only; administrators keep password, email code and authenticator. */
async function member() {
  const { session, admin } = await signedIn();
  if (admin)
    back(
      "error",
      "Administrators sign in with their password and authenticator.",
    );
  return session;
}

/** Sends the person to Google; on return the account hooks store the token and show its photo. */
async function goToGoogle(done: string) {
  if (!googleConfigured())
    back("error", "Google sign-in is not available yet.");
  let url: string | undefined;
  try {
    const result = await getAuth().api.linkSocialAccount({
      headers: await authenticationHeaders(),
      body: {
        provider: "google",
        callbackURL:
          "/dashboard/settings?message=" +
          encodeURIComponent(done) +
          "#sign-in",
        errorCallbackURL: "/dashboard/settings",
      },
    });
    url = result.url;
  } catch {
    url = undefined;
  }
  if (!url) back("error", "Google didn't connect. Try again.");
  redirect(url);
}

/** Everyone may connect Google; for administrators it only brings their photo (they never sign in with it). */
export async function connectGoogle() {
  const { admin } = await signedIn();
  await goToGoogle(
    admin
      ? "Google is connected. Your Google photo now shows on your account."
      : "Google is connected. You can now sign in with Google.",
  );
}

/** Asks Google again, so a photo added or changed in the Google account shows here too. */
export async function refreshGooglePhoto() {
  await signedIn();
  await goToGoogle("Your photo is up to date with your Google account.");
}

export async function disconnectGoogle() {
  await signedIn();
  const auth = getAuth();
  const headers = await authenticationHeaders();
  const accounts = (await auth.api.listUserAccounts({ headers })) as {
    id: string;
    providerId: string;
    accountId: string;
  }[];
  const google = accounts.find((a) => a.providerId === "google");
  if (!google) back("message", "Google is disconnected.");
  if (!mayDisconnectGoogle(accounts.map((a) => a.providerId)))
    back(
      "error",
      "Set a password first, so you can still sign in without Google.",
    );
  let failed = false;
  try {
    await auth.api.unlinkAccount({ headers, body: { accountId: google.id } });
  } catch {
    failed = true;
  }
  revalidatePath("/dashboard", "layout");
  if (failed) back("error", "Google couldn't be disconnected. Try again.");
  back("message", "Google is disconnected.");
}

export async function removePasskey(form: FormData) {
  await member();
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) back("error", "That sign-in couldn't be found.");
  let failed = false;
  try {
    await getAuth().api.deletePasskey({
      headers: await authenticationHeaders(),
      body: { id: id.data },
    });
  } catch {
    failed = true;
  }
  if (failed) back("error", "That sign-in couldn't be removed. Try again.");
  back("message", "Fingerprint or face sign-in removed from this account.");
}

export async function setPhotoHidden(form: FormData) {
  const { session } = await signedIn();
  const hidden = form.get("hidden") === "on";
  await authenticationPool().query(
    'update public.identity_users set "photoHidden"=$2, image=case when $2 then null else image end, "updatedAt"=now() where id=$1',
    [session.user.id, hidden],
  );
  // Showing the photo again uses the Google photo already on file, without another trip to Google.
  if (!hidden) await applyGooglePhoto(authenticationPool(), session.user.id);
  revalidatePath("/dashboard", "layout");
  back(
    "message",
    hidden
      ? "Your initials will show instead of your photo."
      : "Your Google photo will show when Google is connected.",
  );
}

/** Called by the browser after a passkey is saved: emails the account owner a notice. */
export async function passkeyAdded() {
  const session = await member();
  const recent = await authenticationPool().query(
    `select 1 from public.identity_passkeys where "userId"=$1 and "createdAt" > now() - interval '2 minutes'`,
    [session.user.id],
  );
  if (!recent.rowCount) return { ok: false };
  try {
    await sendAccountMail(authenticationPool(), {
      to: session.user.email,
      subject:
        "Fingerprint or face sign-in was added to your CareAtHome account",
      text: "You can now sign in with your fingerprint or face on this device. If this wasn't you, remove it in Settings and change your password.",
    });
  } catch {
    // The passkey is saved; a missed notice must not undo it.
  }
  revalidatePath("/dashboard", "layout");
  return { ok: true };
}
