import Link from "next/link";
import { Fingerprint, KeyRound } from "lucide-react";
import { Panel } from "@/components/care-ui";
import { getI18n } from "@/i18n/server";
import { signInMethods } from "@/modules/accounts/sign-in-methods";
import {
  connectGoogle,
  disconnectGoogle,
  refreshGooglePhoto,
  removePasskey,
  setPhotoHidden,
} from "@/modules/accounts/sign-in-actions";
import { GoogleMark } from "./social-sign-in";
import { AddPasskeyButton } from "./passkey-offer";

/**
 * Settings → Sign-in and security: Google, fingerprint or face, password and photo. Administrators see Google
 * (for their photo), fingerprint or face sign-in (added only right after an authenticator sign-in) and the photo
 * choice; their password sign-in stays password, email code and authenticator.
 */
export async function SignInSecurity({ role }: { role: string }) {
  const { t, dateTime } = await getI18n();
  const m = await signInMethods();
  const admin = role === "admin";
  return (
    <Panel
      id="sign-in"
      title={t("security.title")}
      description={admin ? t("security.adminGoogle") : t("security.intro")}
    >
      <div className="row-list">
        {m.googleAvailable && (
          <div>
            <div className="row-main">
              <strong className="flex items-center gap-2">
                <GoogleMark /> Google
              </strong>
              <span>
                {m.google
                  ? t("security.googleConnected", { email: m.google })
                  : t("security.googleNot")}
              </span>
            </div>
            <div className="row-end">
              {m.google ? (
                <>
                  {!m.photoHidden && (
                    <form action={refreshGooglePhoto}>
                      <button className="light-link">
                        {t("security.refreshPhoto")}
                      </button>
                    </form>
                  )}
                  <form action={disconnectGoogle}>
                    <button className="light-link">
                      {t("security.disconnect")}
                    </button>
                  </form>
                </>
              ) : (
                <form action={connectGoogle}>
                  <button className="light-link">
                    {t("security.connect")}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
        <div>
          <div className="row-main">
            <strong className="flex items-center gap-2">
              <Fingerprint size={20} aria-hidden="true" />{" "}
              {t("security.passkeys")}
            </strong>
            <span>
              {m.passkeys.length
                ? t("security.passkeysCount", { count: m.passkeys.length })
                : t("security.passkeysNone")}
            </span>
          </div>
        </div>
        {m.passkeys.map((p) => (
          <div key={p.id}>
            <div className="row-main">
              <strong>{p.label || t("security.passkeyDefault")}</strong>
              <span>
                {t("security.added", { date: dateTime(p.createdAt) })}
              </span>
            </div>
            <form action={removePasskey} className="row-end">
              <input type="hidden" name="id" value={p.id} />
              <button className="light-link">{t("security.remove")}</button>
            </form>
          </div>
        ))}
        <div>
          {m.fresh && (!admin || m.mfa) ? (
            <AddPasskeyButton />
          ) : (
            <p className="muted">
              {admin ? t("passkey.adminFirst") : t("security.passkeyFresh")}
            </p>
          )}
        </div>
        {!admin && (
          <>
            <div>
              <div className="row-main">
                <strong className="flex items-center gap-2">
                  <KeyRound size={20} aria-hidden="true" /> {t("auth.password")}
                </strong>
                <span>
                  {m.hasPassword
                    ? t("security.passwordSet")
                    : t("security.passwordNone")}
                </span>
              </div>
              <Link
                className="light-link"
                href={m.hasPassword ? "/auth/password" : "/auth/recovery"}
              >
                {m.hasPassword
                  ? t("settings.changePassword")
                  : t("security.setPassword")}
              </Link>
            </div>
          </>
        )}
        <form action={setPhotoHidden} className="form-stack">
          <label className="check-label">
            <input
              type="checkbox"
              name="hidden"
              defaultChecked={m.photoHidden}
            />
            {t("security.photoHidden")}
          </label>
          <button className="light-link">{t("security.savePhoto")}</button>
        </form>
      </div>
    </Panel>
  );
}
