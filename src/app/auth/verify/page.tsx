import { verifyLogin, verifyRecoveryCode } from "@/modules/accounts/actions";
import { SubmitButton } from "@/components/submit-button";
import { getI18n } from "@/i18n/server";
export default async function Verify({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const { message } = await searchParams;
  const { t, text } = await getI18n();
  return (
    <main className="auth-wrap">
      <section className="panel auth-card">
        <p className="eyebrow">{t("auth.securityEyebrow")}</p>
        <h1>{t("auth.verifyTitle")}</h1>
        <p className="muted">{t("auth.verifyText")}</p>
        {message && (
          <p role="alert" className="notice error">
            {text(message)}
          </p>
        )}
        <form action={verifyLogin}>
          <label>
            {t("auth.authenticatorCode")}
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
            />
          </label>
          <SubmitButton>{t("auth.verifyContinue")}</SubmitButton>
        </form>
        <details>
          <summary>{t("auth.useRecovery")}</summary>
          <p>{t("auth.recoveryOnce")}</p>
          <form action={verifyRecoveryCode}>
            <label>
              {t("auth.recoveryCode")}
              <input
                name="recovery_code"
                autoComplete="off"
                minLength={5}
                maxLength={128}
                required
              />
            </label>
            <SubmitButton>{t("auth.continueRecovery")}</SubmitButton>
          </form>
        </details>
      </section>
    </main>
  );
}
