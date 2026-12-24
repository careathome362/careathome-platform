import "server-only";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { Pool } from "pg";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { sendAccountMail } from "@/modules/accounts/email";
import { authenticationOptions } from "./auth-options";
import { applicationDatabaseConfig } from "./config";
import { otpDigest } from "@/modules/accounts/otp-crypto";
import { APIError, getSessionFromCtx } from "better-auth/api";
import {
  googlePicture,
  isVerifiedSignInPath,
  linkDecision,
  mayCreateFromGoogle,
  readSignupRole,
  signupRoleCookieName,
  verifiedSignInBlock,
} from "@/modules/accounts/sign-in-rules";

/** One cookie value from a request's Cookie header. */
function cookieValue(headers: Headers | undefined, name: string) {
  return headers
    ?.get("cookie")
    ?.split(";")
    .map((v) => v.trim())
    .find((v) => v.startsWith(name + "="))
    ?.slice(name.length + 1);
}
/**
 * Show the photo from the account's latest Google ID token (or initials when Google sends none), unless the
 * person chose initials. Runs after every Google sign-in, connect and reconnect ("Refresh photo").
 */
export async function applyGooglePhoto(connection: Pool, userId: string) {
  const google = await connection.query(
    `select a."idToken", u."photoHidden" from public.identity_users u
     left join public.identity_accounts a on a."userId"=u.id and a."providerId"='google'
     where u.id=$1 order by a."updatedAt" desc nulls last limit 1`,
    [userId],
  );
  const row = google.rows[0];
  if (!row || row.photoHidden || !row.idToken) return;
  await connection.query('update public.identity_users set image=$2,"updatedAt"=now() where id=$1', [
    userId,
    googlePicture(row.idToken),
  ]);
}

let pool: Pool | undefined;
export function authenticationPool() {
  if (!pool) {
    pool = new Pool(
      applicationDatabaseConfig(
        {
          DATABASE_URL: process.env.AUTH_DATABASE_URL,
          DATABASE_POOL_MAX: process.env.DATABASE_POOL_MAX,
          VERCEL: process.env.VERCEL,
          LOCAL_REVIEW_DATABASE: process.env.LOCAL_REVIEW_DATABASE,
          NODE_ENV: process.env.NODE_ENV,
        },
        "careathome_auth",
      ),
    );
    pool.on("error", () =>
      console.error("An idle authentication database connection closed."),
    );
  }
  return pool;
}
function makeAuth() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || !/^[a-f0-9]{64,}$/i.test(secret))
    throw new Error("Authentication secret is not configured.");
  const connection = authenticationPool();
  const options = authenticationOptions(
    connection,
    secret,
    process.env.APP_ORIGIN ?? "http://127.0.0.1:3000",
  );
  return betterAuth({
    ...options,
    plugins: [...options.plugins, nextCookies()],
    emailAndPassword: {
      ...options.emailAndPassword,
      sendResetPassword: async ({ user, url }) => {
        await sendAccountMail(connection, {
          to: user.email,
          subject: "Reset your CareAtHome password",
          text: "Use this single-use link to reset your password. Ignore it if you did not request a reset.",
          url,
        });
      },
    },
    databaseHooks: {
      user: {
        create: {
          // A Google account is created only from the create-account page, with the role chosen there.
          before: async (user, context) => {
            if (context?.path !== "/callback/:id") return;
            if (!mayCreateFromGoogle(user.emailVerified === true))
              throw new APIError("FORBIDDEN", {
                code: "GOOGLE_EMAIL_UNVERIFIED",
                message: "Google hasn't verified this email address. Create the account with your email instead.",
              });
            const role = readSignupRole(cookieValue(context.headers, signupRoleCookieName), secret);
            if (!role)
              throw new APIError("FORBIDDEN", {
                code: "CHOOSE_ACCOUNT_TYPE",
                message: "Choose who the account is for, then continue with Google.",
              });
            return { data: { ...user, accountType: role.accountType, profession: role.profession ?? undefined } };
          },
        },
      },
      account: {
        create: {
          before: async (account, context) => {
            if (account.providerId !== "google") return;
            const result = await connection.query(
              'select u."emailVerified", p.role from public.identity_users u join public.profiles p on p.id=u.id where u.id=$1',
              [account.userId],
            );
            if (!result.rows[0])
              throw new APIError("FORBIDDEN", { code: "ADMIN_USE_PASSWORD", message: "Google couldn't be connected." });
            // Administrators may connect Google (for their photo) only from their own signed-in Settings page,
            // never through a Google sign-in attempt; Google sign-in itself stays refused for them below.
            if (result.rows[0].role === "admin") {
              const own = context ? await getSessionFromCtx(context).catch(() => null) : null;
              if (!own || own.user.id !== account.userId)
                throw new APIError("FORBIDDEN", {
                  code: "ADMIN_USE_PASSWORD",
                  message: "Administrators sign in with their password and authenticator.",
                });
            }
            const decision = linkDecision({ emailVerified: result.rows[0].emailVerified === true, role: result.rows[0].role });
            if (decision === "confirm-first")
              throw new APIError("FORBIDDEN", {
                code: "CONFIRM_EMAIL_FIRST",
                message: "Sign in with your password first to confirm your email, then connect Google.",
              });
          },
          // Show the Google photo straight away, and tell the owner when Google is added to an existing account.
          after: async (account) => {
            if (account.providerId !== "google") return;
            await applyGooglePhoto(connection, account.userId).catch(() => undefined);
            try {
              const user = await connection.query(
                'select email, "createdAt" from public.identity_users where id=$1',
                [account.userId],
              );
              const row = user.rows[0];
              if (row && Date.now() - new Date(row.createdAt).getTime() > 2 * 60000)
                await sendAccountMail(connection, {
                  to: row.email,
                  subject: "Google sign-in was added to your CareAtHome account",
                  text: "You can now sign in with Google. If this wasn't you, change your password and contact CareAtHome support.",
                });
            } catch {
              // The sign-in itself has succeeded; a missed notice must not undo it.
            }
          },
        },
        // Reconnecting Google ("Refresh photo") and Google sign-ins store a fresh ID token: show its photo.
        update: {
          after: async (account) => {
            if (account.providerId !== "google" || !account.userId) return;
            await applyGooglePhoto(connection, account.userId).catch(() => undefined);
          },
        },
      },
      session: {
        create: {
          before: async (session, context) => {
            const result = await connection.query(
              'select u."twoFactorEnabled", u."photoHidden", p.active, p.role from public.identity_users u join public.profiles p on p.id=u.id where u.id=$1',
              [session.userId],
            );
            if (!result.rows[0]?.active) return false;
            const signInPath =
              context?.path === "/callback/:id" ? "/callback/" + String(context.params?.id ?? "") : (context?.path ?? "");
            // Google and passkey sign-ins have already verified the person: no email code.
            if (isVerifiedSignInPath(signInPath)) {
              const block = verifiedSignInBlock({
                path: signInPath,
                role: result.rows[0].role,
                twoFactorEnabled: result.rows[0].twoFactorEnabled === true,
              });
              if (block === "admin")
                throw new APIError("FORBIDDEN", {
                  code: "ADMIN_USE_PASSWORD",
                  message: "Administrators sign in with their password and authenticator.",
                });
              if (block === "authenticator")
                throw new APIError("FORBIDDEN", {
                  code: "USE_AUTHENTICATOR",
                  message: "Your account uses an authenticator app. Sign in with your password and code.",
                });
              if (signInPath === "/callback/google") await applyGooglePhoto(connection, session.userId);
              // A user-verified passkey is two factors in one (device + fingerprint, face or PIN).
              return {
                data: {
                  ...session,
                  emailOtpVerified: true,
                  otpPolicyRequired: true,
                  mfaVerified: signInPath === "/passkey/verify-authentication",
                },
              };
            }
            const verifiedPath =
              context?.path === "/two-factor/verify-totp" ||
              context?.path === "/two-factor/verify-backup-code";
            const trusted = context?.headers
              ?.get("cookie")
              ?.split(";")
              .map((v) => v.trim())
              .find((v) => v.startsWith("careathome_device="))
              ?.slice("careathome_device=".length);
            const remembered =
              trusted && /^[a-f0-9]{64}$/.test(trusted)
                ? await connection.query(
                    'select 1 from private.trusted_email_devices d join public.identity_users u on u.id=d.actor where d.token_hash=$1 and d.actor=$2 and d.expires_at>now() and (u."emailVerified" or u."phoneVerified")',
                    [otpDigest(trusted, secret), session.userId],
                  )
                : null;
            return {
              data: {
                ...session,
                emailOtpVerified:
                  Boolean(remembered?.rowCount) ||
                  (verifiedPath && session.emailOtpVerified === true),
                otpPolicyRequired: true,
                mfaVerified:
                  result.rows[0].twoFactorEnabled === true && verifiedPath,
              },
            };
          },
        },
      },
    },
  });
}
let instance: ReturnType<typeof makeAuth> | undefined;
export function getAuth() {
  return (instance ??= makeAuth());
}
// Server actions may rotate a session cookie before rendering the updated page.
// Read the mutable cookie store so that render does not reuse the retired token.
export async function authenticationHeaders() {
  const current = new Headers(await headers());
  current.set("cookie", (await cookies()).toString());
  return current;
}
export const verifiedSession = cache(async () => {
  const session = await getAuth().api.getSession({
    headers: await authenticationHeaders(),
    query: { disableCookieCache: true },
  });
  if (
    !session ||
    (session.session.otpPolicyRequired && !session.session.emailOtpVerified) ||
    Date.now() - new Date(session.session.createdAt).getTime() >= 24 * 3600000
  )
    return null;
  const account = await authenticationPool().query(
    "select active from public.profiles where id=$1",
    [session.user.id],
  );
  return account.rows[0]?.active ? session : null;
});
