import "server-only";
import sharp from "sharp";

const ACCEPTED = new Set(["jpeg", "png", "webp"]);

/**
 * Re-encodes a payment screenshot to WebP, at most 1600 px on its longer side. Decoding and re-encoding
 * drops EXIF data and anything hidden in the original file, so only an image the server made is stored.
 */
export async function normaliseProof(bytes: Buffer): Promise<Buffer | null> {
  try {
    const image = sharp(bytes, {
      limitInputPixels: 40_000_000,
      failOn: "error",
    });
    const meta = await image.metadata();
    if (!meta.format || !ACCEPTED.has(meta.format)) return null;
    for (const quality of [80, 65, 50]) {
      const out = await image
        .clone()
        .rotate()
        .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
        .webp({ quality })
        .toBuffer();
      if (out.length <= 600_000) return out;
    }
    return null;
  } catch {
    return null;
  }
}
