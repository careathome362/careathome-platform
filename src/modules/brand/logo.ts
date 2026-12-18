import "server-only";
import sharp from "sharp";

const ACCEPTED = new Set(["jpeg", "png", "webp", "svg"]);

/**
 * Re-encodes an uploaded logo to a 512 px square PNG with a clear background. Decoding and
 * re-encoding drops metadata and anything hidden in the file, and an SVG becomes plain pixels, so
 * no script or outside link ever reaches a page. Only the server's own PNG is stored.
 */
export async function normaliseLogo(bytes: Buffer): Promise<Buffer | null> {
  try {
    const image = sharp(bytes, {
      limitInputPixels: 40_000_000,
      failOn: "error",
      density: 300,
    });
    const meta = await image.metadata();
    if (!meta.format || !ACCEPTED.has(meta.format)) return null;
    if ((meta.width ?? 0) < 64 || (meta.height ?? 0) < 64) return null;
    return await image
      .rotate()
      .trim({ threshold: 1 })
      .resize(512, 512, {
        fit: "contain",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .png({ compressionLevel: 9 })
      .toBuffer();
  } catch {
    return null;
  }
}
