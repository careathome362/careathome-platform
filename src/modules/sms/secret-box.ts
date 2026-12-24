import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
} from "node:crypto";

/** SMS sender keys are stored encrypted with the server secret (AES-256-GCM), never in clear. */
function key(secret = process.env.BETTER_AUTH_SECRET) {
  if (!secret || !/^[a-f0-9]{64,}$/i.test(secret))
    throw new Error("Server secret unavailable");
  // A key of its own, derived from the server secret, so it is never the same key used elsewhere.
  return createHmac("sha256", Buffer.from(secret, "hex"))
    .update("careathome sms sender keys v1")
    .digest();
}
export function sealSecret(value: string, secret?: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(secret), nonce);
  const body = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), body]).toString("base64");
}
export function openSecret(sealed: string, secret?: string) {
  const raw = Buffer.from(sealed, "base64");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key(secret),
    raw.subarray(0, 12),
  );
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([
    decipher.update(raw.subarray(28)),
    decipher.final(),
  ]).toString("utf8");
}
