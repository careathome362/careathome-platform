import { liveMode } from "@/lib/app-mode";
import { accountEmailMode } from "@/modules/accounts/email";
import Link from "next/link";
import { authenticate } from "@/modules/accounts/actions";
import { configured } from "@/lib/database/server";
import { Button } from "@/components/ui/button";
import { redirect } from "next/navigation";
import { getI18n } from "@/i18n/server";
import { googleConfigured } from "@/lib/database/auth-options";
import { WelcomeArt } from "@/components/brand-art";
import { startGoogle } from "@/modules/accounts/google-actions";
import { GoogleMark, PasskeySignIn } from "@/components/social-sign-in";
import type { MessageKey } from "@/i18n/messages/en";
import { getBrand } from "@/lib/brand-server";
import { ContactFields } from "@/components/contact-fields";
import { MobileField } from "@/components/mobile-field";
import { phoneSignInOn, smsOffered } from "@/modules/sms/send";
import { authenticationPool } from "@/lib/database/auth-server";

/** Plain words for the codes Google sign-in can come back with. */
const googleErrors: Record<string, MessageKey> = {
  signup_disabled: "signin.errNoAccount",
  CHOOSE_ACCOUNT_TYPE: "signin.errChooseType",
  CONFIRM_EMAIL_FIRST: "signin.errConfirmFirst",
  account_not_linked: "signin.errConfirmFirst",
  ADMIN_USE_PASSWORD: "signin.errAdmin",
  access_denied: "signin.errCancelled",
  GOOGLE_EMAIL_UNVERIFIED: "signin.errUnverified",
  USE_AUTHENTICATOR: "signin.errAuthenticator",
};
export default async function Auth({
  searchParams,
}: {
  searchParams: Promise<{
    mode?: string;
    message?: string;
    error?: string;
    as?: string;
  }>;
}) {
  const p = await searchParams;
  if (p.mode === "recover") redirect("/auth/recovery");
  const { t, rich, text } = await getI18n();
  const mode =
    p.mode === "register"
      ? "register"
      : p.mode === "recover"
        ? "recover"
        : "login";
  const google = configured() && googleConfigured();
  // "Register as a nurse / physiotherapist" links open the form with the professional choice already made.
  const { features } = await getBrand();
  const patientsOpen = features.signupPatients,
    prosOpen = features.signupProfessionals;
  const profession =
    prosOpen &&
    (p.as === "nurse" || p.as === "physiotherapist" || !patientsOpen)
      ? p.as === "physiotherapist"
        ? "physiotherapist"
        : "nurse"
      : null;
  const signupClosed = mode === "register" && !patientsOpen && !prosOpen;
  // Phone sign-in can be switched off (migration 060): then the page is exactly as before.
  const phoneOn = configured()
    ? await phoneSignInOn(authenticationPool()).catch(() => false)
    : false;
  const sms =
    mode === "register" && phoneOn
      ? await smsOffered(authenticationPool()).catch(() => false)
      : false;
  return (
    <main className="auth-wrap">
      <section className="auth-intro">
        <p className="eyebrow">{t("auth.eyebrow")}</p>
        <h1>
          {t("auth.line1")}
          <br />
          {t("auth.line2")}
        </h1>
        <p>{t("auth.intro")}</p>
        <WelcomeArt className="auth-art" />
        {!liveMode && (
          <div className="care-note">
            {t("auth.demo")}
            <br />
            <strong>{t("auth.synthetic")}</strong>
          </div>
        )}
      </section>
      <section className="panel auth-card">
        <p className="eyebrow">{t("auth.welcome")}</p>
        <h2>
          {mode === "register"
            ? profession === "nurse"
              ? t("join.titleNurse")
              : profession
                ? t("join.titlePhysio")
                : t("home.start")
            : mode === "recover"
              ? t("auth.recoverTitle")
              : t("auth.loginTitle")}
        </h2>
        <p className="muted">
          {mode === "register"
            ? profession
              ? t("join.registerText")
              : t("auth.registerText")
            : mode === "recover"
              ? accountEmailMode() === "development"
                ? t("auth.recoverText")
                : t("auth.recoverLive")
              : t("auth.loginText")}
        </p>
        {!configured() && <p className="notice">{t("auth.notConfigured")}</p>}
        {p.message && (
          <p role="status" className="notice">
            {text(p.message)}
          </p>
        )}
        {p.error && (
          <p role="alert" className="notice error">
            {t(googleErrors[p.error] ?? "signin.errGeneric")}
          </p>
        )}
        {mode === "login" && (
          <div className="social-stack">
            {google && (
              <form action={startGoogle}>
                <input type="hidden" name="mode" value="login" />
                <button className="social-button">
                  <GoogleMark />
                  {t("signin.google")}
                </button>
              </form>
            )}
            <PasskeySignIn />
          </div>
        )}
        {mode === "login" && google && (
          <p className="or-divider">{t("signin.orEmail")}</p>
        )}
        {signupClosed && (
          <p className="notice" role="status">
            New accounts are paused at the moment. If you already have an
            account, sign in below.
          </p>
        )}
        <form action={authenticate} hidden={signupClosed}>
          <input type="hidden" name="mode" value={mode} />
          {mode === "register" && (
            <>
              <fieldset className="role-choice">
                <legend>{t("signin.whoFor")}</legend>
                <label className="choice-card" hidden={!patientsOpen}>
                  <input
                    type="radio"
                    name="role"
                    value="patient"
                    defaultChecked={!profession}
                  />
                  <strong>{t("signin.forPatient")}</strong>
                  <small>{t("signin.forPatientText")}</small>
                </label>
                <label className="choice-card" hidden={!prosOpen}>
                  <input
                    type="radio"
                    name="role"
                    value="provider"
                    defaultChecked={!!profession}
                  />
                  <strong>{t("signin.forPro")}</strong>
                  <small>{t("signin.forProText")}</small>
                </label>
              </fieldset>
              <label hidden={!prosOpen}>
                {t("signin.profession")}
                <select name="profession" defaultValue={profession ?? "nurse"}>
                  <option value="nurse">{t("pro.nurse")}</option>
                  <option value="physiotherapist">{t("pro.physio")}</option>
                </select>
                <small>{t("auth.professionHint")}</small>
              </label>
              <label className="check-label">
                <input name="privacy_notice" type="checkbox" required />
                <span>
                  {rich(
                    liveMode
                      ? "auth.privacyConsentLive"
                      : "auth.privacyConsent",
                    {
                      privacy: (
                        <Link
                          href="/privacy"
                          className="text-link"
                          target="_blank"
                        >
                          {t("help.privacyLink")}
                        </Link>
                      ),
                    },
                  )}
                </span>
              </label>
              {google && (
                <>
                  <button
                    className="social-button"
                    formAction={startGoogle}
                    formNoValidate
                  >
                    <GoogleMark />
                    {t("signin.google")}
                  </button>
                  <p className="or-divider">{t("signin.orCreateEmail")}</p>
                </>
              )}
              <label>
                {t("auth.fullName")}
                <input
                  name="name"
                  autoComplete="name"
                  minLength={2}
                  maxLength={100}
                  required
                />
              </label>
            </>
          )}
          {mode === "register" && phoneOn ? (
            <ContactFields
              emailPlaceholder={
                liveMode ? "you@example.com" : "you@example.test"
              }
              sms={sms}
              professional={!!profession}
            />
          ) : phoneOn ? (
            <label>
              {t("auth.identifier")}
              <input
                name="email"
                type="text"
                inputMode="email"
                autoComplete="username webauthn"
                placeholder={
                  liveMode
                    ? "you@example.com or 0300 1234567"
                    : "you@example.test or 0300 1234567"
                }
                maxLength={254}
                required
              />
            </label>
          ) : (
            <>
              <label>
                {t("auth.email")}
                <input
                  name="email"
                  type="email"
                  autoComplete={
                    mode === "login" ? "username webauthn" : "email"
                  }
                  placeholder={
                    liveMode ? "you@example.com" : "you@example.test"
                  }
                  maxLength={254}
                  required
                />
              </label>
              {mode === "register" && <MobileField />}
            </>
          )}
          {mode !== "recover" && (
            <label>
              {t("auth.password")}
              <input
                aria-label={t("auth.password")}
                name="password"
                type="password"
                autoComplete={
                  mode === "register" ? "new-password" : "current-password"
                }
                minLength={mode === "register" ? 12 : 1}
                maxLength={128}
                required
              />
              {mode === "register" && <small>{t("auth.passwordHint")}</small>}
            </label>
          )}
          <Button disabled={!configured()}>
            {mode === "register"
              ? t("auth.create")
              : mode === "recover"
                ? t("auth.sendRecovery")
                : t("auth.signIn")}
          </Button>
        </form>
        <div className="auth-links">
          <Link href={mode === "login" ? "/auth?mode=register" : "/auth"}>
            {mode === "login" ? t("help.createLink") : t("auth.backToSignIn")}
          </Link>
          {mode === "login" && (
            <Link href="/auth?mode=recover">{t("auth.forgot")}</Link>
          )}
          {mode === "login" && prosOpen && (
            <Link href="/auth?mode=register&as=nurse">
              {t("join.loginLink")}
            </Link>
          )}
        </div>
      </section>
    </main>
  );
}
