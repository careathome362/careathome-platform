"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin } from "lucide-react";
import { clearHomeLocation, saveHomeLocation } from "@/modules/safety/actions";
import { readPosition } from "@/modules/safety/location";

/** The patient's home spot: read once from the phone while at home, removable at any time. */
export function HomeLocation({ saved }: { saved: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function run(kind: "save" | "remove") {
    setBusy(kind);
    setMessage(null);
    setError(null);
    const result =
      kind === "save" ? await saveHomeLocation(await readPosition()) : await clearHomeLocation();
    setBusy(null);
    if (result.error) setError(result.error);
    else {
      setMessage(kind === "save" ? "Home location saved." : "Home location removed.");
      router.refresh();
    }
  }
  return (
    <div className="form-stack">
      <p>
        <MapPin size={15} className="inline me-1" aria-hidden="true" />
        {saved ?? "Not saved yet."}
      </p>
      <small className="muted">
        Tap this while you are at home. Your professional&apos;s check-in is compared with it for
        visits at your usual address. We read your location only when you tap.
      </small>
      <div className="toolbar">
        <button type="button" className="primary-link" disabled={!!busy} onClick={() => run("save")}>
          {busy === "save"
            ? "Reading your location…"
            : saved
              ? "Update with my current location"
              : "Use my current location"}
        </button>
        {saved && (
          <button type="button" className="text-button" disabled={!!busy} onClick={() => run("remove")}>
            {busy === "remove" ? "Removing…" : "Remove"}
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
