import "server-only";
import { getAuthenticatorName } from "@better-auth/passkey";
import { authenticationHeaders, getAuth } from "@/lib/database/auth-server";
import { googleConfigured, passkeyFreshMs } from "@/lib/database/auth-options";

export type PasskeyRow = { id: string; label: string; createdAt: string };

/** How the signed-in person can sign in: Google, password, passkeys, and whether the session is fresh. */
export async function signInMethods() {
  const auth = getAuth();
  const headers = await authenticationHeaders();
  const [session, accounts, passkeys] = await Promise.all([
    auth.api.getSession({ headers, query: { disableCookieCache: true } }),
    auth.api.listUserAccounts({ headers }).catch(() => []),
    auth.api.listPasskeys({ headers }).catch(() => []),
  ]);
  const providers = (accounts as { providerId: string }[]).map(
    (a) => a.providerId,
  );
  const user = session?.user as
    { email?: string; photoHidden?: boolean } | undefined;
  return {
    googleAvailable: googleConfigured(),
    google: providers.includes("google") ? (user?.email ?? null) : null,
    hasPassword: providers.includes("credential"),
    providers,
    photoHidden: user?.photoHidden === true,
    /** Signed in with the authenticator app (or a passkey) in this session: admins need it to add a passkey. */
    mfa:
      (session?.session as { mfaVerified?: boolean } | undefined)
        ?.mfaVerified === true,
    fresh: session
      ? Date.now() - new Date(session.session.createdAt).getTime() <
        passkeyFreshMs
      : false,
    passkeys: (
      passkeys as {
        id: string;
        name?: string | null;
        aaguid?: string | null;
        createdAt: string | Date;
      }[]
    ).map((p): PasskeyRow => ({
      id: p.id,
      label: p.name || getAuthenticatorName(p.aaguid ?? undefined) || "",
      createdAt: new Date(p.createdAt).toISOString(),
    })),
  };
}
