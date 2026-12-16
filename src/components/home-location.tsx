"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin } from "lucide-react";
import { clearHomeLocation, saveHomeLocation } from "@/modules/safety/actions";
import { readPosition } from "@/modules/safety/location";
import { useI18n } from "@/i18n/client";

/** The patient's home spot: read once from the phone while at home, removable at any time. */
export function HomeLocation({ saved }: { saved: string | null }) {
  const router = useRouter();
  const { t, text } = useI18n();
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function run(kind: "save" | "remove") {
    setBusy(kind);
    setMessage(null);
    setError(null);
    const result =
      kind === "save"
        ? await saveHomeLocation(await readPosition())
        : await clearHomeLocation();
    setBusy(null);
    if (result.error) setError(text(result.error));
    else {
      setMessage(kind === "save" ? t("home.saved") : t("home.removed"));
      router.refresh();
    }
  }
  return (
    <div className="form-stack">
      <p>
        <MapPin size={15} className="inline me-1" aria-hidden="true" />
        {saved ?? t("home.notSaved")}
      </p>
      <small className="muted">{t("home.hint")}</small>
      <div className="toolbar">
        <button
          type="button"
          className="primary-link"
          disabled={!!busy}
          onClick={() => run("save")}
        >
          {busy === "save"
            ? t("wiz.reading")
            : saved
              ? t("home.update")
              : t("home.use")}
        </button>
        {saved && (
          <button
            type="button"
            className="text-button"
            disabled={!!busy}
            onClick={() => run("remove")}
          >
            {busy === "remove" ? t("common.removing") : t("common.remove")}
          </button>
        )}
      </div>
      {message && (
        <p role="status" className="feedback">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="feedback error">
          {error}
        </p>
      )}
    </div>
  );
}
