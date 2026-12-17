import { inflateSync } from "node:zlib";

/**
 * Content checks for uploaded credential documents (OWASP file upload guidance, ASVS 12.2). The file
 * type is already proven by its first bytes; these checks refuse files that could carry code to the
 * administrator who opens them:
 * - PDFs with scripts, launch actions, embedded files, rich media, forms (XFA), automatic actions or
 *   encryption (an encrypted file cannot be checked or reviewed).
 * Photos are rebuilt instead (`cleanImage`), which removes anything hidden in them.
 * This is not a virus scanner; a malware-scanning service is still on the open list
 * (docs/SECURITY_STANDARDS.md).
 */
export type DocumentCheck = { ok: true } | { ok: false; reason: string };

const pdfDanger =
  /\/(JavaScript|JS|Launch|EmbeddedFile|EmbeddedFiles|RichMedia|XFA|AA|Encrypt|SubmitForm|ImportData|GoToR|GoToE)\b/;
const MAX_INFLATED = 25 * 1024 * 1024;

/** PDF names may hide letters as #xx escapes (/J#61vaScript); undo them before looking. */
const unescapeNames = (text: string) =>
  text.replace(/#([0-9a-fA-F]{2})/g, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16)),
  );

/** The PDF text plus every compressed stream inflated, so objects hidden in streams are seen too. */
function pdfText(bytes: Buffer) {
  const raw = bytes.toString("latin1");
  const parts = [raw];
  let total = 0;
  const stream = /stream\r?\n/g;
  let match: RegExpExecArray | null;
  while ((match = stream.exec(raw))) {
    const start = match.index + match[0].length;
    const end = raw.indexOf("endstream", start);
    if (end < 0) break;
    try {
      const inflated = inflateSync(bytes.subarray(start, end), {
        maxOutputLength: MAX_INFLATED,
      });
      total += inflated.length;
      if (total > MAX_INFLATED) return null;
      parts.push(inflated.toString("latin1"));
    } catch {
      // Not a compressed stream (or not Flate): the raw text above already covers it.
    }
    stream.lastIndex = end;
  }
  return unescapeNames(parts.join("\n"));
}

/** Active-content checks for an uploaded PDF. Images are made safe by `cleanImage` instead. */
export function checkPdf(bytes: Buffer): DocumentCheck {
  const text = pdfText(bytes);
  if (text === null)
    return { ok: false, reason: "The PDF is too large to check once opened." };
  const found = pdfDanger.exec(text);
  if (found)
    return {
      ok: false,
      reason:
        found[1] === "Encrypt"
          ? "The PDF is password-protected. Upload a copy without a password."
          : "The PDF contains scripts, attachments or form actions. Print it to a new PDF or upload a photo instead.",
    };
  return { ok: true };
}

/**
 * Decodes and re-encodes a photo of a document (content disarm and reconstruction): anything hidden
 * in or after the picture, and metadata such as GPS location, is dropped, so only an image the server
 * produced is kept. Returns null when the file is not a readable JPEG or PNG.
 */
export async function cleanImage(
  bytes: Buffer,
  type: "image/jpeg" | "image/png",
): Promise<Buffer | null> {
  try {
    const { default: sharp } = await import("sharp");
    const image = sharp(bytes, {
      limitInputPixels: 60_000_000,
      failOn: "error",
    });
    const meta = await image.metadata();
    if (meta.format !== (type === "image/png" ? "png" : "jpeg")) return null;
    const out = image.rotate();
    const cleaned = await (
      type === "image/png"
        ? out.png({ compressionLevel: 9 })
        : out.jpeg({ quality: 88, mozjpeg: true })
    ).toBuffer();
    return cleaned.length <= 5 * 1024 * 1024 ? cleaned : null;
  } catch {
    return null;
  }
}
