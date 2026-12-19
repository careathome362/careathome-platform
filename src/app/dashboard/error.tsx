"use client";
import { useReportError } from "@/components/report-error";
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useReportError("workspace", error);
  return (
    <section className="surface empty-state">
      <h2>We couldn’t load this part of your workspace.</h2>
      <p>
        Please try again. If you were saving a change, check its status before
        submitting it again. The team has been told.
      </p>
      <button className="primary-link" onClick={reset}>
        Try again
      </button>
    </section>
  );
}
