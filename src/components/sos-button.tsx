"use client";
import { useState } from "react";
import Link from "next/link";
import { Phone, Siren } from "lucide-react";
import { raiseSos, type SosResult } from "@/modules/safety/actions";
import { readPosition } from "@/modules/safety/location";
import { emergencyNumbers } from "@/modules/safety/sos";
import { useI18n } from "@/i18n/client";
import { haptic } from "@/lib/haptics";

/** Seconds we wait for a position before sending the SOS anyway: speed matters more here. */
const sosWaitMs = 5000;
const failed: SosResult = {
  ok: false,
  error: "We could not send the alert. Call Rescue 1122 or Police 15 now.",
};

/** One tap plus a confirmation alerts every administrator; call buttons stay on screen throughout. */
export function SosButton({
  booking,
  timezone,
}: {
  booking: string;
  timezone: string;
}) {
  const { t, rich, text, locale } = useI18n();
  const [stage, setStage] = useState<"idle" | "confirm" | "sending" | "done">(
    "idle",
  );
  const [result, setResult] = useState<SosResult | null>(null);
  async function send() {
    setStage("sending");
    const position = await readPosition(sosWaitMs);
    const sent = await raiseSos(booking, position).catch(() => failed);
    setResult(sent);
    setStage("done");
  }
  const time = (iso: string) =>
    new Intl.DateTimeFormat(locale, {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  const contacts = result?.ok ? result.contacts : [];
  return (
    <section className="sos-panel" aria-labelledby="sos-title">
      <h2 id="sos-title" className="sr-only">
        {t("sos.heading")}
      </h2>
      {stage === "idle" && (
        <>
          <button
            type="button"
            className="sos-button"
            onClick={() => {
              haptic("warning");
              setStage("confirm");
            }}
          >
            <Siren size={20} aria-hidden="true" /> {t("sos.button")}
          </button>
          <small>{t("sos.hint")}</small>
        </>
      )}
      {stage === "confirm" && (
        <div role="alertdialog" aria-labelledby="sos-confirm" className="stack">
          <p id="sos-confirm">
            <strong>{t("sos.confirm")}</strong>
          </p>
          <div className="toolbar">
            <button
              type="button"
              className="sos-button"
              onClick={send}
              autoFocus
            >
              {t("sos.send")}
            </button>
            <button
              type="button"
              className="secondary-link"
              onClick={() => setStage("idle")}
            >
              {t("common.cancel")}
            </button>
          </div>
        </div>
      )}
      {stage === "sending" && <p role="status">{t("sos.sending")}</p>}
      {stage === "done" && result?.ok && (
        <p role="status" className="notice">
          <strong>{t("sos.sent", { time: time(result.at) })}</strong>{" "}
          {rich("sos.follow", {
            link: (
              <Link className="text-link" href="/dashboard/support">
                {t("common.helpSupport")}
              </Link>
            ),
          })}
        </p>
      )}
      {stage === "done" && result && !result.ok && (
        <p role="alert" className="notice error">
          {text(result.error)}
        </p>
      )}
      {stage !== "idle" && (
        <ul className="call-list" aria-label={t("sos.callFor")}>
          {emergencyNumbers.map((n) => (
            <li key={n.tel}>
              <a className="call-button urgent" href={"tel:" + n.tel}>
                <Phone size={16} aria-hidden="true" />{" "}
                {t("sos.call", {
                  name: n.tel === "1122" ? t("sos.rescue") : t("sos.police"),
                })}
              </a>
            </li>
          ))}
          {contacts.map((c) => (
            <li key={c.slot}>
              <a
                className="call-button"
                href={"tel:" + c.phone.replace(/[^+0-9]/g, "")}
              >
                <Phone size={16} aria-hidden="true" />{" "}
                {t("sos.call", {
                  name: c.name + (c.relationship ? ` (${c.relationship})` : ""),
                })}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
