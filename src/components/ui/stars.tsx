import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A rating shown as five stars, filled to the nearest half. The stars are decoration: the label
 * (for example "4.5 out of 5") is what screen readers announce.
 */
export function Stars({
  value,
  label,
  size = 16,
  className,
}: {
  value: number;
  label: string;
  size?: number;
  className?: string;
}) {
  const rounded = Math.round(Math.max(0, Math.min(5, value)) * 2) / 2;
  return (
    <span className={cn("stars", className)} role="img" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          className={
            "star " +
            (rounded >= n ? "full" : rounded >= n - 0.5 ? "half" : "empty")
          }
          aria-hidden
        >
          <Star size={size} />
        </span>
      ))}
    </span>
  );
}
