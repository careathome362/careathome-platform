/**
 * Pakistani mobile numbers (docs/PHONE_SIGN_IN.md). People type them many ways: 03001234567,
 * 3001234567, 0300-123 4567, +92 300 1234567 or 0092300...; the app keeps one form, +923001234567.
 */

/** The one stored form, or null when the text isn't a Pakistani mobile number. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/[\s().-]/g, "");
  if (!/^\+?\d{10,14}$/.test(digits)) return null;
  const bare = digits.replace(/^\+/, "");
  const local = bare.startsWith("0092")
    ? bare.slice(4)
    : bare.startsWith("92")
      ? bare.slice(2)
      : bare.startsWith("0")
        ? bare.slice(1)
        : bare;
  return /^3\d{9}$/.test(local) ? "+92" + local : null;
}

/** Whether a sign-in box holds a number rather than an email address. */
export function looksLikePhone(input: string) {
  return !input.includes("@") && /^[+\d\s().-]{7,}$/.test(input.trim());
}

/** 0300 1234567, the way people in Pakistan read their number. */
export function localPhone(phone: string) {
  return "0" + phone.slice(3, 6) + " " + phone.slice(6);
}

/** A stored number for display: 0300 1234567 for our own form, anything else as written. */
export function shownPhone(phone: string) {
  return /^\+923\d{9}$/.test(phone) ? localPhone(phone) : phone;
}

/** 0300 ••••567: enough to recognise your own number, too little to give it away. */
export function maskPhone(phone: string) {
  return "0" + phone.slice(3, 6) + " ••••" + phone.slice(-3);
}

/** 0300 0000000 to 0300 0000999: test numbers whose codes stay in the private test inbox. */
export function isTestPhone(phone: string) {
  return /^\+923000000\d{3}$/.test(phone);
}

/**
 * Accounts made with only a mobile number carry a placeholder address under the reserved .invalid
 * domain (it can never receive mail). It is never shown, and no email is ever sent to it.
 */
export const phoneOnlyDomain = "phone.careathome.invalid";
export function isPhoneOnlyEmail(email: string | null | undefined) {
  return Boolean(email?.toLowerCase().endsWith("@" + phoneOnlyDomain));
}
export function phoneOnlyEmail(random: string) {
  if (!/^[a-f0-9]{16,64}$/.test(random)) throw new Error("Bad placeholder");
  return `ph-${random}@${phoneOnlyDomain}`;
}
/** The email to show for an account, or null when it has only a mobile number. */
export function shownEmail(email: string | null | undefined) {
  return email && !isPhoneOnlyEmail(email) ? email : null;
}
