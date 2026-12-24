/**
 * The SMS text for a code. It starts with the service name (a SIM shows its own number as the sender),
 * and its last line lets Android Chrome offer the code above the keyboard (the WebOTP format:
 * "@<site> #<code>", see https://web.dev/articles/web-otp).
 */
export function smsCodeText(
  code: string,
  action: string,
  name = "CareAtHome",
  origin = process.env.APP_ORIGIN,
) {
  if (!/^\d{6}$/.test(code)) throw new Error("Bad code");
  let host = "";
  try {
    const url = new URL(origin ?? "");
    if (url.protocol === "https:") host = url.host;
  } catch {
    host = "";
  }
  const lines = [
    `${name}: ${code} is your code to ${action}. It expires in 5 minutes. Never share it, even with ${name} staff.`,
  ];
  if (host) lines.push("", `@${host} #${code}`);
  return lines.join("\n");
}
