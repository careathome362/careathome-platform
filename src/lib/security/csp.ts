/**
 * The page Content Security Policy (docs/SECURITY_STANDARDS.md). Each page view gets a fresh,
 * unguessable nonce; only scripts carrying it (and the scripts they load, through
 * 'strict-dynamic') can run, so an injected <script> or inline handler is refused even on
 * this site. Styles keep 'unsafe-inline' because React style attributes need it, and a style
 * cannot run code.
 */
import { tileOrigin } from "../../modules/tracking/tiles";

const safepay = "https://getsafepay.com https://sandbox.api.getsafepay.com";

/** The private bucket's origin: browsers upload credential files straight to it with a signed URL. */
export function storageOrigin(endpoint = process.env.AWS_ENDPOINT_URL_S3) {
  try {
    const url = new URL(endpoint ?? "");
    return url.protocol === "https:" ? url.origin : "";
  } catch {
    return "";
  }
}

/** A fresh nonce: 128 random bits, base64. */
export function newNonce() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

export function pageCsp(
  nonce: string,
  { dev = false, storage = storageOrigin(), tiles = tileOrigin() } = {},
) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https://*.googleusercontent.com ${tiles}`.trim(),
    "font-src 'self' data:",
    `connect-src 'self' ${storage}`.trim(),
    "worker-src 'self'",
    "manifest-src 'self'",
    "media-src 'self'",
    `frame-src ${safepay} https://challenges.cloudflare.com`,
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    `form-action 'self' ${safepay}`,
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}
