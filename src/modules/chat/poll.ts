/**
 * How long an open chat waits before checking for new messages, given how many checks in a row found
 * nothing. Quick during a conversation, slower while it is quiet (each check is a server call), never
 * slower than 30 seconds. A new message, sending, typing or returning to the tab starts again at 0.
 */
export function chatPollDelay(quietChecks: number): number {
  if (!(quietChecks >= 6)) return 5000; // about the first 30 quiet seconds (also NaN and negatives)
  if (quietChecks < 12) return 10000; // the next minute
  if (quietChecks < 24) return 20000; // the next four minutes
  return 30000;
}

/**
 * The fetched messages not already shown. "Messages after the last one" can return that last message
 * again: the database keeps microseconds but times reach the browser rounded to milliseconds.
 */
export function unseen<T extends { id: string }>(
  fresh: T[],
  known: ReadonlySet<string>,
): T[] {
  return fresh.filter((m) => !known.has(m.id));
}
