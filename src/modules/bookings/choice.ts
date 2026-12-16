/** The booking wizard's "Get offers from professionals near you" choice (an open request, migration 032). */
export const OFFERS = "offers";

/**
 * The professional choice to keep when the list of free professionals refreshes. "" means the care team
 * chooses. The person's own pick stays while it is still possible (a listed professional, getting offers
 * for one visit, or the care team); otherwise the preferred professional if listed, otherwise the default:
 * offers for one visit, the care team for a course.
 */
export function keptChoice(
  list: { id: string }[],
  current: string,
  options: {
    mode: "single" | "course";
    preferred?: string | null;
    picked: boolean;
  },
): string {
  const { mode, preferred, picked } = options;
  if (current && list.some((p) => p.id === current)) return current;
  if (current === OFFERS && mode === "single") return current;
  if (current === "" && picked) return current;
  if (preferred && list.some((p) => p.id === preferred)) return preferred;
  return mode === "single" ? OFFERS : "";
}
