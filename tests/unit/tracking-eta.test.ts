import { describe, expect, it } from "vitest";
import {
  agoLabel,
  distanceMetres,
  etaMinutes,
  isStale,
} from "../../src/modules/tracking/eta";

describe("live tracking estimates", () => {
  it("measures distance like the database does", () => {
    const home = { lat: 34.0151, lng: 71.5249 };
    const km = {
      lat: home.lat + (1000 / 6371000) * (180 / Math.PI),
      lng: home.lng,
    };
    expect(distanceMetres(home, home)).toBe(0);
    expect(distanceMetres(home, km)).toBeCloseTo(1000, 0);
  });
  it("gives a cautious arrival time", () => {
    expect(etaMinutes(100)).toBe(0);
    expect(etaMinutes(400)).toBe(2);
    expect(etaMinutes(5000)).toBe(20);
  });
  it("tells live positions from old ones", () => {
    const now = Date.parse("2026-12-18T10:00:00Z");
    expect(isStale(null, now)).toBe(true);
    expect(isStale("2026-12-18T09:59:00Z", now)).toBe(false);
    expect(isStale("2026-12-18T09:56:00Z", now)).toBe(true);
    expect(agoLabel("2026-12-18T09:59:55Z", now)).toBe("just now");
    expect(agoLabel("2026-12-18T09:59:20Z", now)).toBe("40 s ago");
    expect(agoLabel("2026-12-18T09:57:00Z", now)).toBe("3 min ago");
  });
});

describe("map tiles", () => {
  it("defaults to OpenStreetMap and allows only https overrides", async () => {
    const { mapTiles, tileOrigin } =
      await import("../../src/modules/tracking/tiles");
    expect(tileOrigin({})).toBe("https://tile.openstreetmap.org");
    expect(mapTiles({ MAP_TILE_URL: "http://x/{z}" }).url).toContain(
      "openstreetmap",
    );
    expect(
      tileOrigin({
        MAP_TILE_URL: "https://{s}.tiles.example.com/{z}/{x}/{y}.png",
      }),
    ).toBe("https://a.tiles.example.com");
  });
});
