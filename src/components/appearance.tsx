"use client";

import { useId, useRef, useState, useSyncExternalStore } from "react";
import { Monitor, Moon, Sun, SlidersHorizontal, X } from "lucide-react";
import {
  appearanceSnapshot,
  serverAppearanceSnapshot,
  subscribeAppearance,
  saveAppearance,
  validTheme,
} from "@/lib/appearance";
import { useI18n } from "@/i18n/client";

export function AppearancePreferences() {
  const snapshot = useSyncExternalStore(
    subscribeAppearance,
    appearanceSnapshot,
    serverAppearanceSnapshot,
  );
  const [themeValue, readingValue] = snapshot.split(":");
  const theme = validTheme(themeValue),
    large = readingValue === "true";
  const [message, setMessage] = useState("");
  const { t } = useI18n();
  function update(nextTheme = theme, nextLarge = large) {
    setMessage(
      saveAppearance(nextTheme, nextLarge)
        ? t("look.saved")
        : t("look.notSaved"),
    );
  }
  return (
    <div className="appearance-preferences">
      <p className="muted">{t("look.intro")}</p>
      <fieldset>
        <legend>{t("look.theme")}</legend>
        <div className="theme-options">
          {(
            [
              { value: "light", label: t("look.light"), Icon: Sun },
              { value: "dark", label: t("look.dark"), Icon: Moon },
              { value: "system", label: t("look.system"), Icon: Monitor },
            ] as const
          ).map(({ value, label, Icon }) => (
            <button
              type="button"
              key={value}
              aria-pressed={theme === value}
              onClick={() => update(value)}
            >
              <Icon size={22} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <p className="hint">{t("look.systemHint")}</p>
      </fieldset>
      <label className="reading-choice">
        <span>
          <strong>{t("look.larger")}</strong>
          <small>{t("look.largerHint")}</small>
        </span>
        <input
          type="checkbox"
          checked={large}
          onChange={(event) => update(theme, event.target.checked)}
        />
      </label>
      <p role="status" className="hint appearance-feedback">
        {message || t("look.private")}
      </p>
    </div>
  );
}

export function AppearanceControl() {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  return (
    <>
      <button
        type="button"
        className="appearance-trigger"
        onClick={() => dialog.current?.showModal()}
        aria-label={t("look.open")}
        aria-haspopup="dialog"
      >
        <SlidersHorizontal size={18} aria-hidden="true" />
        <span>{t("look.button")}</span>
      </button>
      <dialog ref={dialog} className="appearance-dialog" aria-labelledby={id}>
        <div className="appearance-heading">
          <div>
            <p className="eyebrow">{t("look.eyebrow")}</p>
            <h2 id={id}>{t("look.title")}</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label={t("look.close")}
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <AppearancePreferences />
        <button
          type="button"
          className="primary-link"
          onClick={() => dialog.current?.close()}
        >
          {t("look.done")}
        </button>
      </dialog>
    </>
  );
}
