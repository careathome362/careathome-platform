import sharp from "sharp";
import { getLogo } from "@/lib/brand-server";

const headers = {
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
  "Cross-Origin-Resource-Policy": "same-origin",
};
const sizes = new Set([32, 180, 192, 512]);

/**
 * The administrator's uploaded logo as a PNG, at one of the sizes the site and installed app use.
 * Every save changes the ?v= number in the address, so a long cache never shows an old logo.
 */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const size = Number(query.get("size") ?? 512);
  const maskable = query.get("maskable") === "1";
  const missing = () =>
    new Response(null, {
      status: 404,
      headers: { ...headers, "Cache-Control": "public, max-age=60" },
    });
  if (!sizes.has(size)) return missing();
  const logo = await getLogo().catch(() => null);
  if (!logo) return missing();
  // A maskable icon keeps the logo inside the middle 80%, on white, so phone shapes never crop it.
  const inner = maskable ? Math.round(size * 0.7) : size;
  let image = sharp(logo).resize(inner, inner, {
    fit: "contain",
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  });
  if (maskable) {
    const pad = Math.floor((size - inner) / 2);
    image = image.extend({
      top: pad,
      bottom: size - inner - pad,
      left: pad,
      right: size - inner - pad,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    });
  }
  const png = await image.png().toBuffer();
  return new Response(new Uint8Array(png), {
    headers: {
      ...headers,
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
