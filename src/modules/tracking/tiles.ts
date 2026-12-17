/**
 * Map tiles for live tracking. OpenStreetMap's own tile server suits a pilot (light use, with
 * attribution); set MAP_TILE_URL and MAP_TILE_ATTRIBUTION to a paid provider before heavy use.
 * The patient's browser fetches the tiles, so the provider sees roughly which area is on screen,
 * never who is looking or why.
 */
const osm = {
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
};

export function mapTiles(
  env: Record<string, string | undefined> = process.env,
) {
  const url = env.MAP_TILE_URL?.trim();
  return url && url.startsWith("https://")
    ? { url, attribution: env.MAP_TILE_ATTRIBUTION?.trim() || osm.attribution }
    : osm;
}

/** The tile host's origin, for the page's img-src. */
export function tileOrigin(
  env: Record<string, string | undefined> = process.env,
) {
  try {
    return new URL(mapTiles(env).url.replace(/\{[a-z]\}/g, "a")).origin;
  } catch {
    return "";
  }
}
