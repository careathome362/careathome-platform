"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { haptic } from "@/lib/haptics";

const THRESHOLD = 72;

/**
 * Pull down at the top of the page to reload its data, like a native app. Only in the installed app
 * (standalone display, including the Android app): browsers already have their own pull to refresh.
 * Ignored while a dialog is open or when the touch starts in a form field or a scrolling area.
 */
export function PullToRefresh() {
  const router = useRouter();
  const { t } = useI18n();
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const start = useRef<number | null>(null);
  const distance = useRef(0);
  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (!standalone) return;
    const onStart = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        window.scrollY > 0 ||
        document.querySelector("dialog[open]") ||
        target?.closest("input, textarea, select, [data-no-pull], .chip-row")
      )
        return;
      start.current = e.touches[0].clientY;
      distance.current = 0;
    };
    const onMove = (e: TouchEvent) => {
      if (start.current === null) return;
      const delta = e.touches[0].clientY - start.current;
      if (delta <= 0 || window.scrollY > 0) {
        start.current = null;
        setPull(0);
        return;
      }
      // Resistance: the indicator moves slower than the finger.
      const next = Math.min(110, delta * 0.5);
      if (distance.current < THRESHOLD && next >= THRESHOLD) haptic();
      distance.current = next;
      setPull(next);
    };
    const onEnd = () => {
      if (start.current === null) return;
      start.current = null;
      if (distance.current >= THRESHOLD) {
        setRefreshing(true);
        router.refresh();
        window.setTimeout(() => {
          setRefreshing(false);
          setPull(0);
        }, 900);
      } else setPull(0);
      distance.current = 0;
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [router]);
  if (!pull && !refreshing) return null;
  const ready = pull >= THRESHOLD;
  return (
    <div
      className={"ptr" + (refreshing ? " refreshing" : "")}
      style={{ ["--pull" as string]: (refreshing ? THRESHOLD : pull) + "px" }}
      role="status"
    >
      <RefreshCw
        size={18}
        aria-hidden
        style={{ transform: `rotate(${pull * 3}deg)` }}
      />
      <span>
        {refreshing
          ? t("ptr.refreshing")
          : ready
            ? t("ptr.release")
            : t("ptr.pull")}
      </span>
    </div>
  );
}
