"use client";
import { createAuthClient } from "better-auth/client";
import { passkeyClient } from "@better-auth/passkey/client";

/** Browser side of passkey (fingerprint or face) sign-in and registration. Everything else uses server actions. */
export const authClient = createAuthClient({ plugins: [passkeyClient()] });

/** Whether this device can use a fingerprint, face or screen-lock passkey. */
/** True on any browser that can use passkeys at all: this device's fingerprint, face or screen lock,
 * a security key, or a phone nearby (QR code). Older browsers without WebAuthn get false. */
export function passkeysSupported() {
  return typeof window !== "undefined" && "PublicKeyCredential" in window;
}

/** Whether the browser can offer saved passkeys in the email field's autofill. */
export async function passkeyAutofillAvailable() {
  try {
    return (
      passkeysSupported() &&
      typeof PublicKeyCredential.isConditionalMediationAvailable ===
        "function" &&
      (await PublicKeyCredential.isConditionalMediationAvailable())
    );
  } catch {
    return false;
  }
}

export { deviceLabel } from "./device-label";

export async function passkeysAvailable() {
  try {
    return (
      typeof window !== "undefined" &&
      "PublicKeyCredential" in window &&
      (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
    );
  } catch {
    return false;
  }
}
