"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Image from "next/image";
import { Download, X } from "lucide-react";
import { useI18n } from "@/i18n/client";

type InstallEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
const DISMISS_KEY = "careathome-install-dismissed";
const VIEWS_KEY = "careathome-page-views";
// Counts each page view once, even when React runs effects twice in development.
let countedPath = "";
export function AppInstall() {
  const [visible, setVisible] = useState(false);
  // An automatic offer is a slim banner; the full guidance opens only when asked for.
  const [compact, setCompact] = useState(false);
  const [installed, setInstalled] = useState(true);
  const [ios, setIos] = useState(false);
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newVersion, setNewVersion] = useState(false);
  const [message, setMessage] = useState("");
  const { t, rich } = useI18n();
  const prompt = useRef<InstallEvent | null>(null);
  const path = usePathname();
  const offered = useRef(false);

  // Never on the first screen: offer installing on public pages from the second page view on.
  useEffect(() => {
    if (
      offered.current ||
      path.startsWith("/dashboard") ||
      path.startsWith("/auth")
    )
      return;
    let views = 0;
    let dismissed = 0;
    try {
      views = Number(localStorage.getItem(VIEWS_KEY) ?? 0);
      if (countedPath !== path) {
        countedPath = path;
        views += 1;
        localStorage.setItem(VIEWS_KEY, String(views));
      }
      dismissed = Number(localStorage.getItem(DISMISS_KEY));
    } catch {
      /* Storage may be unavailable in private browsing. */
    }
    if (views < 2 || (dismissed && Date.now() - dismissed < 7 * 86400000))
      return;
    const timer = setTimeout(() => {
      offered.current = true;
      setCompact(true);
      setVisible(true);
    }, 1500);
    return () => clearTimeout(timer);
  }, [path]);
  // The workspace menu's "Install app" opens the same guidance.
  useEffect(() => {
    const open = () => {
      setCompact(false);
      setVisible(true);
    };
    window.addEventListener("careathome:install", open);
    return () => window.removeEventListener("careathome:install", open);
  }, []);

  useEffect(() => {
    const standalone = matchMedia("(display-mode: standalone)");
    const isInstalled = () =>
      standalone.matches ||
      !!(navigator as Navigator & { standalone?: boolean }).standalone;
    const timer = setTimeout(() => {
      setInstalled(isInstalled());
      setIos(
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
          (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
      );
    }, 0);
    const onPrompt = (event: Event) => {
      event.preventDefault();
      prompt.current = event as InstallEvent;
      setAvailable(true);
    };
    const onInstalled = () => {
      setInstalled(true);
      setVisible(false);
      prompt.current = null;
      setAvailable(false);
    };
    const onDisplay = () => {
      setInstalled(isInstalled());
      if (isInstalled()) setVisible(false);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    standalone.addEventListener("change", onDisplay);

    let registration: ServiceWorkerRegistration | undefined;
    let disposed = false;
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        // "fast" turns on keeping the app's built files; off under `next dev`, whose files change while you work.
        .register(
          process.env.NODE_ENV === "production" ? "/sw.js?fast=1" : "/sw.js",
          { scope: "/", updateViaCache: "none" },
        )
        .then((value) => {
          registration = value;
          return value.update();
        })
        .catch(() => {
          /* The online site remains usable if worker setup fails. */
        });
    }
    async function checkVersion() {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      try {
        const response = await fetch("/api/app-version", {
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) return;
        const data = await response.json();
        if (
          !disposed &&
          typeof data.version === "string" &&
          data.version !== process.env.NEXT_PUBLIC_APP_VERSION
        )
          setNewVersion(true);
      } catch {
        /* Retry on next focus or interval. */
      }
      registration?.update().catch(() => {});
    }
    // Every 30 minutes as a backstop; returning to the app or coming back online also checks.
    const interval = setInterval(checkVersion, 30 * 60000);
    document.addEventListener("visibilitychange", checkVersion);
    window.addEventListener("online", checkVersion);
    void checkVersion();
    return () => {
      disposed = true;
      clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      standalone.removeEventListener("change", onDisplay);
      document.removeEventListener("visibilitychange", checkVersion);
      window.removeEventListener("online", checkVersion);
    };
  }, []);

  function dismiss() {
    setVisible(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* Optional preference only. */
    }
  }
  async function install() {
    const event = prompt.current;
    if (!event) return;
    setBusy(true);
    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (choice.outcome === "accepted") {
        setVisible(false);
        setInstalled(true);
      } else setMessage(t("install.later"));
    } catch {
      setMessage(t("install.retry"));
    } finally {
      prompt.current = null;
      setAvailable(false);
      setBusy(false);
    }
  }
  return (
    <>
      {!installed && !visible && (
        <aside className="app-install-access" aria-label={t("install.label")}>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setCompact(false);
              setVisible(true);
            }}
          >
            <Download size={16} /> {t("install.open")}
          </button>
        </aside>
      )}
      {visible && !installed && compact && (
        <aside
          className="app-install-banner"
          aria-labelledby="app-install-title"
        >
          <Image
            src="/icons/app-192.png"
            width={36}
            height={36}
            alt=""
            unoptimized
          />
          <div>
            <h2 id="app-install-title">{t("install.title")}</h2>
            <p>{t("install.short")}</p>
          </div>
          {available ? (
            <button
              type="button"
              className="primary-link"
              disabled={busy}
              onClick={install}
            >
              <Download size={16} />
              {busy ? t("install.opening") : t("install.install")}
            </button>
          ) : (
            <button
              type="button"
              className="light-link"
              onClick={() => setCompact(false)}
            >
              {t("install.how")}
            </button>
          )}
          <button
            type="button"
            className="icon-button"
            aria-label={t("install.notNow")}
            onClick={dismiss}
          >
            <X size={18} />
          </button>
          {message && <p role="status">{message}</p>}
        </aside>
      )}
      {visible && !installed && !compact && (
        <aside className="app-install-card" aria-labelledby="app-install-title">
          <button
            type="button"
            className="icon-button app-install-close"
            aria-label={t("install.dismiss")}
            onClick={dismiss}
          >
            <X size={18} />
          </button>
          <Image
            src="/icons/app-192.png"
            width={52}
            height={52}
            alt=""
            unoptimized
          />
          <h2 id="app-install-title">{t("install.title")}</h2>
          <p>{rich("install.text", { app: <strong>CareAtHome</strong> })}</p>
          {available ? (
            <button
              type="button"
              className="primary-link"
              disabled={busy}
              onClick={install}
            >
              <Download size={18} />
              {busy ? t("install.opening") : t("install.install")}
            </button>
          ) : ios ? (
            <ol>
              <li>
                {rich("install.ios1", { safari: <strong>Safari</strong> })}
              </li>
              <li>
                {rich("install.ios2", {
                  share: <strong>Share</strong>,
                  add: <strong>Add to Home Screen</strong>,
                })}
              </li>
              <li>
                {rich("install.ios3", {
                  webapp: <strong>Open as Web App</strong>,
                  addButton: <strong>Add</strong>,
                })}
              </li>
            </ol>
          ) : (
            <p>
              {rich("install.android", {
                install: <strong>Install app</strong>,
                home: <strong>Add to Home screen</strong>,
              })}
            </p>
          )}
          <small>{t("install.internet")}</small>
          {message && <p role="status">{message}</p>}
          <button type="button" className="text-button" onClick={dismiss}>
            {t("install.notNow")}
          </button>
        </aside>
      )}
      {newVersion && (
        <aside className="app-update" aria-label={t("install.updateLabel")}>
          <p role="status">
            <strong>{t("install.updateTitle")}</strong>{" "}
            {t("install.updateText")}
          </p>
          <button
            type="button"
            className="primary-link"
            onClick={() => location.reload()}
          >
            {t("install.refresh")}
          </button>
        </aside>
      )}
    </>
  );
}
