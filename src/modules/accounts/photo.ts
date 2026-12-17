import "server-only";
import sharp from "sharp";

const ACCEPTED = new Set(["jpeg", "png", "webp"]);

/**
 * Re-encodes a professional's photo to a 512 px square WebP. Decoding and re-encoding drops
 * EXIF data (including GPS location) and anything hidden in the original file, so only an image
 * the server produced is stored.
 */
export async function normalisePhoto(bytes: Buffer): Promise<Buffer | null> {
  try {
    const image = sharp(bytes, {
      limitInputPixels: 40_000_000,
      failOn: "error",
    });
    const meta = await image.metadata();
    if (!meta.format || !ACCEPTED.has(meta.format)) return null;
    return await image
      .rotate()
      .resize(512, 512, { fit: "cover", position: "attention" })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    return null;
  }
}
