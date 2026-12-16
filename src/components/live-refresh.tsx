"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { chatPollDelay } from "@/modules/chat/poll";

/**
 * Refreshes the page's server data while something is live (an open request's offers), with the chat's
 * back-off: quick at first, slower while nothing changes, quick again when `count` changes or the page
 * becomes visible. Hidden pages do not refresh.
 */
export function LiveRefresh({
  active,
  count = 0,
}: {
  active: boolean;
  count?: number;
}) {
  const router = useRouter();
  const quiet = useRef(0);
  useEffect(() => {
    quiet.current = 0;
  }, [count]);
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      if (document.visibilityState === "visible") {
        router.refresh();
        quiet.current += 1;
      }
      timer = setTimeout(tick, chatPollDelay(quiet.current));
    };
    timer = setTimeout(tick, chatPollDelay(0));
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        quiet.current = 0;
        router.refresh();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active, router]);
  return null;
}

/** "Open for 42 more minutes", updated every 15 seconds; starts from the server's value (no mismatch). */
export function Countdown({
  until,
  minutes,
}: {
  until: string;
  minutes: number;
}) {
  const { t } = useI18n();
  const [left, setLeft] = useState(minutes);
  useEffect(() => {
    const id = setInterval(
      () =>
        setLeft(
          Math.max(0, Math.ceil((Date.parse(until) - Date.now()) / 60000)),
        ),
      15000,
    );
    return () => clearInterval(id);
  }, [until]);
  return (
    <span className="countdown" role="timer">
      {left > 0 ? t("req.openFor", { minutes: left }) : t("req.closing")}
    </span>
  );
}
