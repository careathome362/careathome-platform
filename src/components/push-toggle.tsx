"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { useI18n } from "@/i18n/client";
import {
  removePushSubscription,
  savePushSubscription,
} from "@/modules/notifications/push-actions";

type State =
  "loading" | "on" | "off" | "blocked" | "unsupported" | "unavailable";

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** Settings → Phone notifications (SRS FR-076): turn web push on or off for this device. */
export function PushToggle({ publicKey }: { publicKey: string | null }) {
  const { t } = useI18n();
  const [state, setState] = useState<State>("loading");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      let next: State;
      if (!publicKey) next = "unavailable";
      else if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      )
        next = "unsupported";
      else if (Notification.permission === "denied") next = "blocked";
      else {
        const registration = await navigator.serviceWorker.getRegistration();
        next = (await registration?.pushManager.getSubscription())
          ? "on"
          : "off";
      }
      if (live) setState(next);
    })().catch(() => live && setState("unsupported"));
    return () => {
      live = false;
    };
  }, [publicKey]);

  async function turnOn() {
    if (!publicKey) return;
    setBusy(true);
    setError("");
    try {
      if ((await Notification.requestPermission()) !== "granted") {
        setState("blocked");
        return;
      }
      const registration =
        (await navigator.serviceWorker.getRegistration()) ??
        (await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        }));
      await navigator.serviceWorker.ready;
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes(publicKey),
        }));
      const result = await savePushSubscription(subscription.toJSON());
      if (result.ok) setState("on");
      else {
        await subscription.unsubscribe().catch(() => undefined);
        setError(result.error ?? t("push.failed"));
      }
    } catch {
      setError(t("push.failed"));
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    try {
      const subscription = await (
        await navigator.serviceWorker.getRegistration()
      )?.pushManager.getSubscription();
      if (subscription) {
        await removePushSubscription(subscription.endpoint);
        await subscription.unsubscribe();
      }
      setState("off");
    } catch {
      setError(t("push.failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="form-stack" data-testid="push-toggle">
      <p className="muted">{t("push.intro")}</p>
      {state === "on" || state === "off" ? (
        <>
          <p role="status">
            {state === "on" ? t("push.enabled") : t("push.disabled")}
          </p>
          <button
            type="button"
            className="light-link flex items-center gap-2"
            disabled={busy}
            onClick={state === "on" ? turnOff : turnOn}
          >
            {state === "on" ? (
              <BellOff size={18} aria-hidden="true" />
            ) : (
              <Bell size={18} aria-hidden="true" />
            )}
            {state === "on" ? t("push.off") : t("push.on")}
          </button>
        </>
      ) : state === "loading" ? null : (
        <p className="notice">{t(("push." + state) as "push.blocked")}</p>
      )}
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
