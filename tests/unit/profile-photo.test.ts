import { describe, expect, it, vi } from "vitest";
import sharp from "sharp";
vi.mock("server-only", () => ({}));
import { normalisePhoto } from "../../src/modules/accounts/photo";

const photo = (format: "jpeg" | "png", withExif = false) => {
  let image = sharp({
    create: { width: 900, height: 600, channels: 3, background: "#7a9" },
  });
  if (withExif)
    image = image.withExif({
      IFD0: { Copyright: "secret-home-address" },
    });
  return image[format]().toBuffer();
};

describe("professional photo re-encoding", () => {
  it("turns a JPEG or PNG into a 512 px square WebP", async () => {
    for (const format of ["jpeg", "png"] as const) {
      const out = await normalisePhoto(await photo(format));
      expect(out).not.toBeNull();
      const meta = await sharp(out!).metadata();
      expect(meta).toMatchObject({ format: "webp", width: 512, height: 512 });
    }
  });

  it("drops embedded metadata such as EXIF", async () => {
    const out = await normalisePhoto(await photo("jpeg", true));
    const meta = await sharp(out!).metadata();
    expect(meta.exif).toBeUndefined();
    expect(out!.includes(Buffer.from("secret-home-address"))).toBe(false);
  });

  it("refuses files that are not photos, including disguised ones", async () => {
    expect(
      await normalisePhoto(Buffer.from("%PDF-1.7 not a photo")),
    ).toBeNull();
    expect(
      await normalisePhoto(
        Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"),
      ),
    ).toBeNull();
    expect(await normalisePhoto(Buffer.alloc(0))).toBeNull();
  });
});
