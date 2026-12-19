"use client";
import { Button } from "@/components/ui/button";
import { useReportError } from "@/components/report-error";
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useReportError("site", error);
  return (
    <main className="page-shell">
      <section className="panel">
        <h1>We couldn’t load this page.</h1>
        <p className="muted my-5">
          Something went wrong on our side and the team has been told. Please
          try again in a moment. No records have been removed.
        </p>
        <Button onClick={reset}>Try again</Button>
      </section>
    </main>
  );
}
