/** Prices are in minor units (Rs 1 = 100); offers move in Rs 100 steps. */
export const PRICE_STEP = 10000;
export type Band = { min: number; max: number };

/**
 * The allowed price range for a service: 70–150% of its standard price by default, rounded inward to
 * Rs 100 steps. Mirrors private.price_band in migration 032, which is the authority.
 */
export function priceBand(
  standardMinor: number,
  minPercent = 70,
  maxPercent = 150,
): Band {
  const min =
    Math.ceil((standardMinor * minPercent) / (100 * PRICE_STEP)) * PRICE_STEP;
  const max =
    Math.floor((standardMinor * maxPercent) / (100 * PRICE_STEP)) * PRICE_STEP;
  return { min, max: Math.max(min, max) };
}

/** The nearest Rs 100 step inside the band. */
export function clampToBand(priceMinor: number, band: Band): number {
  const stepped = Math.round(priceMinor / PRICE_STEP) * PRICE_STEP;
  return Math.min(band.max, Math.max(band.min, stepped));
}
