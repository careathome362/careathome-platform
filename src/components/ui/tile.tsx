import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A large choice tile around a native radio or checkbox, so keyboard, screen reader and form
 * behaviour stay the browser's own. Pass the input as the first child.
 */
export function ChoiceTile({
  children,
  icon,
  className,
}: {
  children: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("choice-tile", className)}>
      {children}
      {icon && (
        <span className="choice-tile-icon" aria-hidden>
          {icon}
        </span>
      )}
    </label>
  );
}

/** A number with a short caption, for trust facts such as visits completed or years of experience. */
export function Fact({
  value,
  label,
  icon,
}: {
  value: ReactNode;
  label: string;
  icon?: ReactNode;
}) {
  return (
    <div className="fact">
      {icon && (
        <span className="fact-icon" aria-hidden>
          {icon}
        </span>
      )}
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}
