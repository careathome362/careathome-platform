"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Fingerprint } from "lucide-react";
import { useI18n } from "@/i18n/client";
import {
  authClient,
  passkeyAutofillAvailable,
  passkeysSupported,
} from "@/lib/auth-client";

/** Google's own "G" mark, as Google's branding guidelines ask for on sign-in buttons. */
export function GoogleMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}

/**
 * "Sign in with fingerprint or face". Shown on every browser that supports passkeys: the browser offers
 * this device's fingerprint, face or screen lock, a security key, or a QR code to use a phone, so it
 * works on computers without a fingerprint reader too. Saved passkeys also appear in the email field's
 * autofill where the browser supports it.
 */
export function PasskeySignIn() {
  const { t } = useI18n();
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  useEffect(() => {
    let live = true;
    queueMicrotask(() => live && setAvailable(passkeysSupported()));
    // Autofill: a quiet request that completes only if the person picks a passkey from the email field.
    void passkeyAutofillAvailable().then((yes) => {
      if (!live || !yes) return;
      authClient.signIn
        .passkey({ autoFill: true })
        .then((result) => {
          if (live && result && !result.error) {
            router.replace("/dashboard");
            router.refresh();
          }
        })
        .catch(() => undefined);
    });
    return () => {
      live = false;
    };
  }, [router]);
  if (!available) return null;
  async function signIn() {
    setBusy(true);
    setError("");
    const result = await authClient.signIn
      .passkey()
      .catch(() => ({ error: { message: "" } }));
    if (result?.error) {
      setBusy(false);
      setError(t("signin.passkeyFailed"));
      return;
    }
    router.replace("/dashboard");
    router.refresh();
  }
  return (
    <div className="social-stack">
      <button
        type="button"
        className="social-button"
        onClick={signIn}
        disabled={busy}
      >
        <Fingerprint size={20} aria-hidden="true" />
        {busy ? t("signin.passkeyBusy") : t("signin.passkey")}
      </button>
      <small className="passkey-hint">{t("signin.passkeyHint")}</small>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
