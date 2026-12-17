"use client";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, Marker } from "leaflet";
import { useI18n } from "@/i18n/client";
import { loadTrip, type Trip } from "@/modules/tracking/actions";
import {
  agoLabel,
  distanceMetres,
  etaMinutes,
  followEveryMs,
  isStale,
} from "@/modules/tracking/eta";
import { distanceLabel } from "@/modules/safety/location";

/**
 * The patient's (and administrator's) live view of a professional on their way: a map with both
 * points, the distance and a cautious arrival estimate. It asks for the latest position every
 * 15 seconds while the page is visible, and every 30 seconds before the trip starts.
 */
export function TripMap({
  booking,
  initial,
  name,
  tiles,
}: {
  booking: string;
  initial: Trip;
  name: string;
  tiles: { url: string; attribution: string };
}) {
  const { t } = useI18n();
  const [trip, setTrip] = useState(initial);
  const [now, setNow] = useState(() => Date.now());
  const [offline, setOffline] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const pro = useRef<Marker | null>(null);
  const fitted = useRef(false);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = setInterval(() => setNow(Date.now()), 5000);
    async function poll() {
      if (!active) return;
      if (document.visibilityState === "visible") {
        try {
          const fresh = await loadTrip(booking);
          if (!active) return;
          setTrip(fresh);
          setOffline(false);
        } catch {
          if (active) setOffline(true);
        }
      }
      timer = setTimeout(poll, trip.active ? followEveryMs : 30000);
    }
    timer = setTimeout(poll, trip.active ? followEveryMs : 30000);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        clearTimeout(timer);
        void poll();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      clearTimeout(timer);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [booking, trip.active]);

  const here =
    trip.active && trip.lat !== null && trip.lng !== null
      ? { lat: trip.lat, lng: trip.lng }
      : null;
  const home =
    trip.homeLat !== null && trip.homeLng !== null
      ? { lat: trip.homeLat, lng: trip.homeLng }
      : null;

  // Draws the map once there is something to show, then moves the professional's pin in place.
  useEffect(() => {
    if (!here || !box.current) return;
    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled || !box.current) return;
      const pin = (kind: string, label: string) =>
        L.divIcon({
          className: "",
          html: `<span class="trip-pin ${kind}" aria-hidden="true"></span>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
          tooltipAnchor: [0, -14],
          ...(label ? {} : {}),
        });
      if (!map.current) {
        map.current = L.map(box.current, {
          zoomControl: true,
          attributionControl: true,
          scrollWheelZoom: false,
        });
        map.current.attributionControl.setPrefix(false);
        L.tileLayer(tiles.url, {
          maxZoom: 19,
          attribution: tiles.attribution,
        }).addTo(map.current);
        if (home)
          L.marker([home.lat, home.lng], {
            icon: pin("home", t("trip.home")),
            title: t("trip.home"),
            keyboard: false,
          }).addTo(map.current);
      }
      if (!pro.current)
        pro.current = L.marker([here.lat, here.lng], {
          icon: pin("pro", name),
          title: name,
          keyboard: false,
        }).addTo(map.current);
      else pro.current.setLatLng([here.lat, here.lng]);
      if (!fitted.current) {
        fitted.current = true;
        if (home)
          map.current.fitBounds(
            L.latLngBounds([
              [here.lat, here.lng],
              [home.lat, home.lng],
            ]),
            { padding: [48, 48], maxZoom: 16 },
          );
        else map.current.setView([here.lat, here.lng], 15);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [here?.lat, here?.lng, home?.lat, home?.lng, name, t, tiles]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      map.current?.remove();
      map.current = null;
      pro.current = null;
    },
    [],
  );

  if (!trip.active)
    return (
      <section className="trip-card waiting" aria-live="polite">
        <span className="trip-dot" aria-hidden />
        <div>
          <strong>{t("trip.waitTitle")}</strong>
          <p>{t("trip.waitText", { name })}</p>
        </div>
      </section>
    );

  const metres = here && home ? distanceMetres(here, home) : null;
  const minutes = metres !== null ? etaMinutes(metres) : null;
  const stale = isStale(trip.locatedAt, now);
  return (
    <section className="trip-card live" aria-live="polite">
      <div className="trip-head">
        <span className={"trip-dot" + (stale ? "" : " on")} aria-hidden />
        <div>
          <strong>{t("trip.onWay", { name })}</strong>
          <p>
            {!here
              ? t("trip.locating")
              : offline
                ? t("trip.reconnecting")
                : trip.locatedAt &&
                  t(stale ? "trip.lastSeen" : "trip.updated", {
                    ago: agoLabel(trip.locatedAt, now),
                  })}
          </p>
        </div>
        {minutes !== null && (
          <div className="trip-eta">
            <strong>
              {minutes === 0 ? t("trip.arriving") : t("trip.eta", { minutes })}
            </strong>
            {metres !== null && minutes > 0 && (
              <span>{t("trip.away", { distance: distanceLabel(metres) })}</span>
            )}
          </div>
        )}
      </div>
      {here && (
        <div
          ref={box}
          className="trip-map"
          role="img"
          aria-label={t("trip.mapLabel")}
        />
      )}
      {here && !home && <p className="trip-note">{t("trip.noHome")}</p>}
      <p className="trip-note">{t("trip.privacy")}</p>
    </section>
  );
}
