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

/** A readable name for a new passkey, such as "Android phone · Chrome" or "Windows · Edge". */
export function deviceLabel(
  ua = typeof navigator === "undefined" ? "" : navigator.userAgent,
) {
  const device = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android phone"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac OS X|Macintosh/.test(ua)
            ? "Mac"
            : /CrOS/.test(ua)
              ? "Chromebook"
              : /Linux/.test(ua)
                ? "Linux"
                : "This device";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /SamsungBrowser/.test(ua)
      ? "Samsung Internet"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "";
  return browser ? device + " · " + browser : device;
}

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
