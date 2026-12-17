"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Navigation, Square } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { readPosition, type Position } from "@/modules/safety/location";
import {
  shareTripPosition,
  startTrip,
  stopTrip,
} from "@/modules/tracking/actions";
import { agoLabel, shareEveryMs } from "@/modules/tracking/eta";

type State = "idle" | "starting" | "sharing" | "ended";

/**
 * The professional's "I'm on the way" control. Sharing uses the phone's position only while this
 * page is open, sends it every 20 seconds, and stops when the visit starts or they tap Stop.
 */
export function OnTheWay({
  booking,
  active,
  name,
}: {
  booking: string;
  active: boolean;
  name: string;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [state, setState] = useState<State>(active ? "sharing" : "idle");
  const [error, setError] = useState("");
  const [located, setLocated] = useState<boolean | null>(null);
  const [sentAt, setSentAt] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const latest = useRef<Position | null>(null);
  const sent = useRef<Position | null>(null);

  const send = useCallback(async () => {
    const p = latest.current;
    if (!p || p === sent.current) return;
    try {
      const still = await shareTripPosition(booking, p);
      sent.current = p;
      setSentAt(new Date().toISOString());
      if (!still) setState("ended");
    } catch {
      // Try again on the next round; the patient sees "last seen" meanwhile.
    }
  }, [booking]);

  useEffect(() => {
    if (state !== "sharing") return;
    const geo = navigator.geolocation;
    let watch: number | undefined;
    let lock: { release(): Promise<void> } | undefined;
    if (geo)
      watch = geo.watchPosition(
        (p) => {
          latest.current = {
            lat: p.coords.latitude,
            lng: p.coords.longitude,
            accuracy: Number.isFinite(p.coords.accuracy)
              ? p.coords.accuracy
              : null,
          };
          setLocated(true);
        },
        () => setLocated(false),
        { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 },
      );
    else queueMicrotask(() => setLocated(false));
    // Keeps the screen awake while travelling, where the phone allows it.
    const nav = navigator as Navigator & {
      wakeLock?: {
        request(kind: "screen"): Promise<{ release(): Promise<void> }>;
      };
    };
    nav.wakeLock
      ?.request("screen")
      .then((l) => (lock = l))
      .catch(() => undefined);
    const first = setTimeout(send, 3000);
    const every = setInterval(send, shareEveryMs);
    const tick = setInterval(() => setNow(Date.now()), 5000);
    return () => {
      if (watch !== undefined) geo?.clearWatch(watch);
      clearTimeout(first);
      clearInterval(every);
      clearInterval(tick);
      void lock?.release().catch(() => undefined);
    };
  }, [state, send]);

  async function go() {
    setError("");
    setState("starting");
    const p = await readPosition();
    const r = await startTrip(booking, p);
    if (!r.ok) {
      setError(r.error ?? "");
      setState("idle");
      return;
    }
    latest.current = p;
    sent.current = p;
    setLocated(p !== null);
    if (p) setSentAt(new Date().toISOString());
    setState("sharing");
    router.refresh(); // the next step at the bottom becomes "Start visit"
  }

  async function stop() {
    setState("ended");
    await stopTrip(booking).catch(() => undefined);
    router.refresh();
  }

  if (state === "sharing")
    return (
      <section className="trip-card sharing" aria-live="polite">
        <div className="trip-head">
          <span className="trip-dot on" aria-hidden />
          <div>
            <strong>{t("trip.sharing", { name })}</strong>
            <p>
              {located === false
                ? t("trip.noLocation", { name })
                : sentAt
                  ? t("trip.sent", { ago: agoLabel(sentAt, now) })
                  : t("trip.starting")}
            </p>
          </div>
        </div>
        <p className="trip-note">{t("trip.sharingText")}</p>
        <button type="button" className="secondary-link" onClick={stop}>
          <Square size={15} aria-hidden /> {t("trip.stop")}
        </button>
      </section>
    );

  return (
    <section className="trip-card ready">
      <div className="trip-head">
        <span className="trip-dot" aria-hidden />
        <div>
          <strong>
            {state === "ended" ? t("trip.ended") : t("trip.title")}
          </strong>
          <p>{t("trip.goText", { name })}</p>
        </div>
      </div>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="primary-link"
        onClick={go}
        disabled={state === "starting"}
        aria-busy={state === "starting"}
      >
        <Navigation size={17} aria-hidden />
        {state === "starting"
          ? t("trip.starting")
          : state === "ended"
            ? t("trip.again")
            : t("trip.go")}
      </button>
    </section>
  );
}
