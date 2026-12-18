"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Fingerprint } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { authClient, deviceLabel, passkeysAvailable } from "@/lib/auth-client";
import { passkeyAdded } from "@/modules/accounts/sign-in-actions";

const LATER_KEY = "careathome-passkey-later";

/** Adds a fingerprint or face sign-in for this device; shows a plain message when it can't. */
export function AddPasskeyButton({
  label,
  onDone,
}: {
  label?: string;
  onDone?: () => void;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function add() {
    setBusy(true);
    setError("");
    const result = await authClient.passkey
      .addPasskey({ name: deviceLabel() })
      .catch(() => ({ error: { message: "" } }));
    if (result?.error) {
      setBusy(false);
      setError(
        /sign in again/i.test(result.error.message ?? "")
          ? t("passkey.signInAgain")
          : /authenticator code/i.test(result.error.message ?? "")
            ? t("passkey.adminFirst")
            : t("passkey.failed"),
      );
      return;
    }
    await passkeyAdded();
    setBusy(false);
    onDone?.();
    router.refresh();
  }
  return (
    <div className="stack">
      <button
        type="button"
        className="primary-link"
        onClick={add}
        disabled={busy}
      >
        <Fingerprint size={18} aria-hidden="true" />
        {busy ? t("signin.passkeyBusy") : (label ?? t("passkey.add"))}
      </button>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** One-time card after signing in: "Sign in with your fingerprint next time?" */
export function PasskeyOffer({
  fresh,
  hasPasskey,
}: {
  fresh: boolean;
  hasPasskey: boolean;
}) {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!fresh || hasPasskey) return;
    let live = true;
    let later = 0;
    try {
      later = Number(localStorage.getItem(LATER_KEY));
    } catch {
      /* Storage may be unavailable. */
    }
    if (later && Date.now() - later < 30 * 86400000) return;
    void passkeysAvailable().then((yes) => live && setShow(yes));
    return () => {
      live = false;
    };
  }, [fresh, hasPasskey]);
  if (!show) return null;
  function notNow() {
    try {
      localStorage.setItem(LATER_KEY, String(Date.now()));
    } catch {
      /* Optional preference only. */
    }
    setShow(false);
  }
  return (
    <section className="passkey-offer" aria-labelledby="passkey-offer-title">
      <Fingerprint size={28} aria-hidden="true" />
      <div>
        <h2 id="passkey-offer-title">{t("passkey.offerTitle")}</h2>
        <p>{t("passkey.offerText")}</p>
        <div className="hero-actions">
          <AddPasskeyButton
            label={t("passkey.turnOn")}
            onDone={() => setShow(false)}
          />
          <button type="button" className="light-link" onClick={notNow}>
            {t("passkey.notNow")}
          </button>
        </div>
      </div>
    </section>
  );
}
