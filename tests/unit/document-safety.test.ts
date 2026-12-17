import { describe, expect, it } from "vitest";
import { deflateSync } from "node:zlib";
import sharp from "sharp";
import {
  checkPdf,
  cleanImage,
} from "../../src/modules/verification/document-safety";

const pdf = (body: string) =>
  Buffer.from(
    `%PDF-1.7\n1 0 obj << /Type /Catalog /Pages 2 0 R ${body} >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n`,
    "latin1",
  );

describe("PDF checks", () => {
  it("accepts a plain document", () => {
    expect(checkPdf(pdf("")).ok).toBe(true);
  });
  it("refuses scripts, launch actions, attachments and automatic actions", () => {
    for (const body of [
      "/OpenAction << /S /JavaScript /JS (app.alert(1)) >>",
      "/OpenAction << /S /Launch /F (cmd.exe) >>",
      "/Names << /EmbeddedFiles 3 0 R >>",
      "/AA << /O 4 0 R >>",
      "/AcroForm << /XFA 5 0 R >>",
    ])
      expect(checkPdf(pdf(body)).ok).toBe(false);
  });
  it("sees through #xx name escapes", () => {
    expect(checkPdf(pdf("/OpenAction << /S /J#61vaScript >>")).ok).toBe(false);
  });
  it("sees inside compressed object streams", () => {
    const hidden = deflateSync(Buffer.from("<< /S /JavaScript /JS (x) >>"));
    const file = Buffer.concat([
      Buffer.from(
        "%PDF-1.7\n3 0 obj << /Type /ObjStm /Filter /FlateDecode >>\nstream\n",
      ),
      hidden,
      Buffer.from("\nendstream\nendobj\n%%EOF\n"),
    ]);
    expect(checkPdf(file).ok).toBe(false);
  });
  it("refuses password-protected files with a clear reason", () => {
    const locked = checkPdf(pdf("/Encrypt 6 0 R"));
    expect(locked.ok).toBe(false);
    expect(!locked.ok && locked.reason).toMatch(/password/);
  });
});

describe("photo rebuilding", () => {
  const photo = (format: "png" | "jpeg") =>
    sharp({
      create: { width: 40, height: 30, channels: 3, background: "#195c50" },
    })
      [format]()
      .withMetadata({
        exif: { IFD0: { Copyright: "Synthetic GPS test" } },
      })
      .toBuffer();

  it("drops anything hidden after the picture", async () => {
    const png = Buffer.concat([
      await photo("png"),
      Buffer.from("<script>alert(1)</script>"),
    ]);
    const cleaned = await cleanImage(png, "image/png");
    expect(cleaned).not.toBeNull();
    expect(cleaned!.toString("latin1")).not.toContain("<script>");
    expect(cleaned!.subarray(-8, -4).toString()).toBe("IEND");
  });
  it("drops metadata such as location", async () => {
    const jpeg = await photo("jpeg");
    expect((await sharp(jpeg).metadata()).exif).toBeDefined();
    const cleaned = await cleanImage(jpeg, "image/jpeg");
    expect((await sharp(cleaned!).metadata()).exif).toBeUndefined();
  });
  it("refuses a file that is not really the stated picture type", async () => {
    expect(await cleanImage(await photo("png"), "image/jpeg")).toBeNull();
    expect(
      await cleanImage(Buffer.from("not an image"), "image/png"),
    ).toBeNull();
  });
});
