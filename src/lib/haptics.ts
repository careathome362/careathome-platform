/**
 * A short vibration on supported phones (Android Chrome and the Android app), as a native app gives on a
 * tap. Does nothing where vibration is unsupported (iOS, desktop) or when the person asked for reduced
 * motion.
 */
export function haptic(kind: "tap" | "success" | "warning" = "tap") {
  if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const pattern =
    kind === "tap" ? 8 : kind === "success" ? [10, 40, 18] : [30, 60, 30];
  try {
    navigator.vibrate(pattern);
  } catch {
    /* Some browsers throw before the first user gesture. */
  }
}
