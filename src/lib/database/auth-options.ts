import type { Pool } from "pg";
import type { BetterAuthOptions } from "better-auth";
import { twoFactor } from "better-auth/plugins";
import { passkey } from "@better-auth/passkey";
import { z } from "zod";
import { authenticationBuckets } from "./auth-throttle.ts";
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";
import { passkeyRegistrationBlock } from "../../modules/accounts/sign-in-rules.ts";

/** Google sign-in is offered only when the owner has configured a Google OAuth client. */
export function googleConfigured(
  env: Record<string, string | undefined> = process.env,
) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}
/** Adding a passkey needs a sign-in from the last 10 minutes. */
export const passkeyFreshMs = 10 * 60 * 1000;

/** Shared by schema generation and the runtime; passwords use Better Auth's hashing. */
export function authenticationOptions(
  database: Pool,
  secret: string,
  baseURL: string,
) {
  return {
    appName: "CareAtHome",
    database,
    secret,
    baseURL,
    trustedOrigins: [baseURL],
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // A new account must not choose its own photo address: photos come only from a connected Google account.
        if (
          ctx.path === "/sign-up/email" &&
          ctx.body &&
          typeof ctx.body === "object" &&
          "image" in ctx.body
        )
          throw new APIError("BAD_REQUEST", {
            message: "Registration could not be completed.",
          });
        // Passkeys: only patients and professionals, and only right after signing in.
        if (
          ctx.path === "/passkey/generate-register-options" ||
          ctx.path === "/passkey/verify-registration"
        ) {
          const current = await getSessionFromCtx(ctx);
          if (!current)
            throw new APIError("UNAUTHORIZED", { message: "Sign in first." });
          const role = await database.query(
            "select role from public.profiles where id=$1",
            [current.user.id],
          );
          // A session that has not passed the email code (only the password) must not add a sign-in method.
          const block = passkeyRegistrationBlock({
            emailOtpVerified:
              (current.session as { emailOtpVerified?: boolean })
                .emailOtpVerified === true,
            role: role.rows[0]?.role ?? "admin",
            createdAt: current.session.createdAt,
            mfaVerified:
              (current.session as { mfaVerified?: boolean }).mfaVerified ===
              true,
          });
          if (block === "admin")
            throw new APIError("FORBIDDEN", {
              message:
                "Sign in with your password and authenticator code, then add a fingerprint sign-in.",
            });
          if (block === "verify-first")
            throw new APIError("FORBIDDEN", {
              message: "Finish signing in with your email code first.",
            });
          if (block === "stale")
            throw new APIError("FORBIDDEN", {
              message: "Sign in again to add a fingerprint or face sign-in.",
            });
        }
        if (
          ![
            "/sign-in/email",
            "/sign-up/email",
            "/request-password-reset",
            "/reset-password",
            "/verify-password",
            "/change-password",
            "/revoke-session",
            "/revoke-sessions",
            "/revoke-other-sessions",
            "/two-factor/enable",
            "/two-factor/disable",
            "/two-factor/generate-backup-codes",
            "/two-factor/verify-totp",
            "/two-factor/verify-backup-code",
            "/passkey/verify-authentication",
          ].includes(ctx.path)
        )
          return;
        for (const bucket of authenticationBuckets(
          ctx.path,
          ctx.body,
          ctx.headers,
          secret,
          Boolean(process.env.VERCEL),
        )) {
          const result = await database.query(
            `insert into private.auth_attempts(key_hash) values($1)
        on conflict(key_hash) do update set
        attempts=case when auth_attempts.window_started < now()-make_interval(secs => $2) then 1 else auth_attempts.attempts+1 end,
        window_started=case when auth_attempts.window_started < now()-make_interval(secs => $2) then now() else auth_attempts.window_started end
        returning attempts`,
            [bucket.key, bucket.window],
          );
          if (result.rows[0].attempts > bucket.max) {
            // The first refusal in a window is recorded, which alerts administrators (migration 049).
            if (result.rows[0].attempts === bucket.max + 1)
              await database
                .query("select private.note_sign_in_throttled()")
                .catch(() => undefined);
            throw new APIError("TOO_MANY_REQUESTS", {
              message:
                bucket.window > 60
                  ? "Too many attempts for this account. Wait an hour, or reset your password."
                  : "Too many attempts. Wait a minute and try again.",
            });
          }
        }
      }),
    },
    advanced: { database: { generateId: "uuid" as const } },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      autoSignIn: false,
      revokeSessionsOnPasswordReset: true,
    },
    user: {
      modelName: "identity_users",
      additionalFields: {
        photoHidden: {
          type: "boolean" as const,
          required: false,
          defaultValue: false,
          input: false,
        },
        accountType: {
          type: "string" as const,
          required: true,
          defaultValue: "patient",
          validator: { input: z.enum(["patient", "provider"]) },
        },
        profession: {
          type: "string" as const,
          required: false,
          validator: { input: z.enum(["nurse", "physiotherapist"]).optional() },
        },
      },
    },
    session: {
      modelName: "identity_sessions",
      expiresIn: 30 * 60,
      updateAge: 60,
      cookieCache: { enabled: false },
      additionalFields: {
        emailOtpVerified: {
          type: "boolean" as const,
          defaultValue: false,
          input: false,
        },
        otpPolicyRequired: {
          type: "boolean" as const,
          defaultValue: true,
          input: false,
        },
        mfaVerified: {
          type: "boolean" as const,
          defaultValue: false,
          input: false,
        },
      },
    },
    account: {
      modelName: "identity_accounts",
      // Google may join an existing account only when Google has verified that email and the account's own
      // email is confirmed (no "trusted provider" shortcut); the hooks also refuse administrator accounts.
      accountLinking: {
        enabled: true,
        requireLocalEmailVerified: true,
        allowDifferentEmails: false,
      },
    },
    ...(googleConfigured()
      ? {
          socialProviders: {
            google: {
              clientId: process.env.GOOGLE_CLIENT_ID!,
              clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
              // The provider asks only for openid, email and profile by default; nothing more is added.
              prompt: "select_account" as const,
              // The sign-in button never creates accounts; only the create-account page does.
              disableImplicitSignUp: true,
            },
          },
        }
      : {}),
    verification: { modelName: "identity_verifications" },
    rateLimit: {
      enabled: true,
      storage: "database" as const,
      modelName: "identity_rate_limits",
      window: 60,
      max: 30,
    },
    plugins: [
      twoFactor({
        issuer: "CareAtHome",
        schema: { twoFactor: { modelName: "identity_two_factors" } },
      }),
      passkey({
        rpID: new URL(baseURL).hostname,
        rpName: "CareAtHome",
        origin: baseURL,
        schema: { passkey: { modelName: "identity_passkeys" } },
        // Discoverable passkeys work without typing an email (and in the browser's autofill), on any
        // phone or computer, with a security key, or by scanning a QR code with a phone.
        authenticatorSelection: {
          residentKey: "required",
          userVerification: "required",
        },
        authentication: {
          // Every passkey sign-in must be confirmed with fingerprint, face, PIN or screen lock.
          afterVerification: async ({ verification }) => {
            if (!verification.authenticationInfo?.userVerified)
              throw new APIError("UNAUTHORIZED", {
                message:
                  "Confirm with your fingerprint, face or screen lock to sign in.",
              });
          },
        },
      }),
    ],
  } satisfies BetterAuthOptions;
}
