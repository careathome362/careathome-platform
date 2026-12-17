import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** A small rounded label, for specialties, areas, durations and filters. */
export function Chip({
  children,
  tone = "neutral",
  icon,
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "brand" | "warn";
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn("chip", tone !== "neutral" && "chip-" + tone, className)}
    >
      {icon}
      {children}
    </span>
  );
}

/** A chip that is a link, such as a free time that opens the booking flow at that time. */
export function ChipLink({
  href,
  children,
  label,
  className,
}: {
  href: string;
  children: ReactNode;
  label?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      className={cn("chip chip-action", className)}
    >
      {children}
    </Link>
  );
}

/** A row of chips that wraps on narrow screens. */
export function ChipRow({
  children,
  label,
  className,
}: {
  children: ReactNode;
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={cn("chip-row", className)}
      role={label ? "group" : undefined}
      aria-label={label}
    >
      {children}
    </div>
  );
}
