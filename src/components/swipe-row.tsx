"use client";
import { useRef, useState, type ReactNode } from "react";
import { haptic } from "@/lib/haptics";

const THRESHOLD = 90;

/**
 * Swipe a row left on a touch screen to run its main action (the first form inside, such as "Mark as
 * read"). The same action stays available as a normal button, so nothing depends on swiping.
 */
export function SwipeRow({
  children,
  hint,
  className = "",
  disabled = false,
}: {
  children: ReactNode;
  /** Short text revealed behind the row while swiping. */
  hint: string;
  className?: string;
  /** Rows with nothing to do (already read) do not move. */
  disabled?: boolean;
}) {
  const row = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [dx, setDx] = useState(0);
  const [done, setDone] = useState(false);
  if (disabled) return <>{children}</>;
  return (
    <div className={"swipe-row " + className + (done ? " swiped" : "")}>
      <span className="swipe-hint" aria-hidden>
        {hint}
      </span>
      <div
        ref={row}
        className="swipe-content"
        style={dx ? { transform: `translateX(${dx}px)` } : undefined}
        onTouchStart={(e) => {
          start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchMove={(e) => {
          if (!start.current) return;
          const x = e.touches[0].clientX - start.current.x;
          const y = e.touches[0].clientY - start.current.y;
          // A mostly vertical move is a scroll, not a swipe.
          if (Math.abs(y) > Math.abs(x)) {
            start.current = null;
            setDx(0);
            return;
          }
          const next = Math.max(-140, Math.min(0, x));
          if (dx > -THRESHOLD && next <= -THRESHOLD) haptic();
          setDx(next);
        }}
        onTouchEnd={() => {
          start.current = null;
          if (dx <= -THRESHOLD) {
            const form = row.current?.querySelector("form");
            if (form) {
              setDone(true);
              haptic("success");
              form.requestSubmit();
            }
          }
          setDx(0);
        }}
      >
        {children}
      </div>
    </div>
  );
}
