"use client";
import { createAuthClient } from "better-auth/client";
import { passkeyClient } from "@better-auth/passkey/client";

/** Browser side of passkey (fingerprint or face) sign-in and registration. Everything else uses server actions. */
export const authClient = createAuthClient({ plugins: [passkeyClient()] });

/** Whether this device can use a fingerprint, face or screen-lock passkey. */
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
