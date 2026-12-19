"use client";
import { useReportError } from "@/components/report-error";

/** Last-resort screen when even the page frame fails. It has to bring its own html and body. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useReportError("app", error);
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          padding: 24,
          color: "#163d32",
          background: "#f6f8f6",
        }}
      >
        <main style={{ maxWidth: 480, margin: "15vh auto" }}>
          <h1 style={{ fontSize: 24 }}>Something went wrong.</h1>
          <p style={{ lineHeight: 1.6 }}>
            The team has been told. Please try again in a moment. No records
            have been removed. In an emergency, call Rescue 1122.
          </p>
          <button
            onClick={reset}
            style={{
              marginTop: 16,
              minHeight: 46,
              padding: "12px 20px",
              border: 0,
              borderRadius: 12,
              background: "#0B5D4B",
              color: "#fff",
              fontSize: 15,
              fontWeight: 600,
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
