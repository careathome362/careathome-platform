"use client";
import { useState } from "react";
import Link from "next/link";
import { Phone, Siren } from "lucide-react";
import { raiseSos, type SosResult } from "@/modules/safety/actions";
import { readPosition } from "@/modules/safety/location";
import { emergencyNumbers } from "@/modules/safety/sos";

/** Seconds we wait for a position before sending the SOS anyway: speed matters more here. */
const sosWaitMs = 5000;
const failed: SosResult = {
  ok: false,
  error: "We could not send the alert. Call Rescue 1122 or Police 15 now.",
};

/** One tap plus a confirmation alerts every administrator; call buttons stay on screen throughout. */
export function SosButton({ booking, timezone }: { booking: string; timezone: string }) {
  const [stage, setStage] = useState<"idle" | "confirm" | "sending" | "done">("idle");
  const [result, setResult] = useState<SosResult | null>(null);
  async function send() {
    setStage("sending");
    const position = await readPosition(sosWaitMs);
    const sent = await raiseSos(booking, position).catch(() => failed);
    setResult(sent);
    setStage("done");
  }
  const time = (iso: string) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  const contacts = result?.ok ? result.contacts : [];
  return (
    <section className="sos-panel" aria-labelledby="sos-title">
      <h2 id="sos-title" className="sr-only">
        Emergency help
      </h2>
      {stage === "idle" && (
        <>
          <button type="button" className="sos-button" onClick={() => setStage("confirm")}>
            <Siren size={20} aria-hidden="true" /> SOS — I need help
          </button>
          <small>Alerts the CareAtHome care team at once. For a medical emergency, also call Rescue 1122.</small>
        </>
      )}
      {stage === "confirm" && (
        <div role="alertdialog" aria-labelledby="sos-confirm" className="stack">
          <p id="sos-confirm">
            <strong>Send an emergency alert to the CareAtHome care team?</strong>
          </p>
          <div className="toolbar">
            <button type="button" className="sos-button" onClick={send} autoFocus>
              Send alert
            </button>
            <button type="button" className="secondary-link" onClick={() => setStage("idle")}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {stage === "sending" && <p role="status">Sending your alert…</p>}
      {stage === "done" && result?.ok && (
        <p role="status" className="notice">
          <strong>Alert sent to the care team at {time(result.at)}.</strong> They will contact you as soon
          as possible. You can follow it in{" "}
          <Link className="text-link" href="/dashboard/support">
            Help &amp; support
          </Link>
          .
        </p>
      )}
      {stage === "done" && result && !result.ok && (
        <p role="alert" className="notice error">
          {result.error}
        </p>
      )}
      {stage !== "idle" && (
        <ul className="call-list" aria-label="Call for help">
          {emergencyNumbers.map((n) => (
            <li key={n.tel}>
              <a className="call-button urgent" href={"tel:" + n.tel}>
                <Phone size={16} aria-hidden="true" /> Call {n.label}
              </a>
            </li>
          ))}
          {contacts.map((c) => (
            <li key={c.slot}>
              <a className="call-button" href={"tel:" + c.phone.replace(/[^+0-9]/g, "")}>
                <Phone size={16} aria-hidden="true" /> Call {c.name}
                {c.relationship ? ` (${c.relationship})` : ""}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
