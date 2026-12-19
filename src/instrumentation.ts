import type { Instrumentation } from "next";
import { safeServerError } from "@/lib/telemetry";

export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  const safe = safeServerError(
    typeof error === "object" && error !== null && "digest" in error
      ? error.digest
      : undefined,
    context.routeType,
    request.method,
  );
  // Deliberately omit headers, cookies, request paths and exception text.
  console.error(JSON.stringify(safe));
  // Email alert (docs/MONITORING.md). The mailer needs Node.js, so the edge proxy only logs.
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.ALERT_EMAIL) {
    const { sendOpsAlert } = await import("@/lib/ops-alert");
    await sendOpsAlert("server_error", {
      Digest: safe.digest,
      "Route type": safe.routeType,
      Method: safe.method,
    });
  }
};
