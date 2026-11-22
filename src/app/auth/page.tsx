import Link from "next/link";
import { authenticate } from "@/modules/accounts/actions";
import { configured } from "@/lib/database/server";
import { Button } from "@/components/ui/button";
import { redirect } from "next/navigation";
import { getI18n } from "@/i18n/server";
export default async function Auth({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; message?: string }>;
}) {
  const p = await searchParams;
  if (p.mode === "recover") redirect("/auth/recovery");
  const { t, rich, text } = await getI18n();
  const mode =
    p.mode === "register" ? "register" : p.mode === "recover" ? "recover" : "login";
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
        <div className="care-note">
          {t("auth.demo")}
          <br />
          <strong>{t("auth.synthetic")}</strong>
        </div>
      </section>
      <section className="panel auth-card">
        <p className="eyebrow">{t("auth.welcome")}</p>
        <h2>
          {mode === "register"
            ? t("home.start")
            : mode === "recover"
              ? t("auth.recoverTitle")
              : t("auth.loginTitle")}
        </h2>
        <p className="muted">
          {mode === "register"
            ? t("auth.registerText")
            : mode === "recover"
              ? t("auth.recoverText")
              : t("auth.loginText")}
        </p>
        {!configured() && <p className="notice">{t("auth.notConfigured")}</p>}
        {p.message && (
          <p role="status" className="notice">
            {text(p.message)}
          </p>
        )}
        <form action={authenticate}>
          <input type="hidden" name="mode" value={mode} />
          {mode === "register" && (
            <>
              <label>
                {t("auth.fullName")}
                <input name="name" autoComplete="name" minLength={2} maxLength={100} required />
              </label>
              <label>
                {t("auth.accountType")}
                <select name="role">
                  <option value="patient">{t("auth.patientOption")}</option>
                  <option value="provider">{t("auth.providerOption")}</option>
                </select>
              </label>
              <label>
                {t("auth.profession")}
                <select name="profession">
                  <option value="nurse">{t("pro.nurse")}</option>
                  <option value="physiotherapist">{t("pro.physio")}</option>
                </select>
                <small>{t("auth.professionHint")}</small>
              </label>
            </>
          )}
          <label>
            {t("auth.email")}
            <input
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.test"
              maxLength={254}
              required
            />
          </label>
          {mode !== "recover" && (
            <label>
              {t("auth.password")}
              <input
                aria-label={t("auth.password")}
                name="password"
                type="password"
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                minLength={mode === "register" ? 12 : 1}
                maxLength={128}
                required
              />
              {mode === "register" && <small>{t("auth.passwordHint")}</small>}
            </label>
          )}
          {mode === "register" && (
            <label className="check-label">
              <input name="privacy_notice" type="checkbox" required />
              <span>
                {rich("auth.privacyConsent", {
                  privacy: (
                    <Link href="/privacy" className="text-link" target="_blank">
                      {t("help.privacyLink")}
                    </Link>
                  ),
                })}
              </span>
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
          {mode === "login" && <Link href="/auth?mode=recover">{t("auth.forgot")}</Link>}
        </div>
      </section>
    </main>
  );
}
