/** True when a message seems to contain a phone number (Pakistani mobiles or long digit runs). */
export function looksLikePhoneNumber(text: string): boolean {
  // Join digits separated only by spaces or dashes, then look for mobile-length numbers.
  const joined = text.replace(/(?<=\d)[\s-]+(?=\d)/g, "");
  return /(?:\+?92|0)3\d{9}/.test(joined) || /\d{10,}/.test(joined);
}
