"use client";
import { useEffect } from "react";

/** Tell the team a screen failed (docs/MONITORING.md): only the area and the error digest are sent. */
export function useReportError(
  area: "site" | "workspace" | "app",
  error?: Error & { digest?: string },
) {
  useEffect(() => {
    try {
      const body = JSON.stringify({ area, digest: error?.digest });
      if (!navigator.sendBeacon?.("/api/client-error", body))
        void fetch("/api/client-error", {
          method: "POST",
          body,
          keepalive: true,
        }).catch(() => {});
    } catch {
      // Reporting is best effort and must never break the error screen.
    }
  }, [area, error]);
}
