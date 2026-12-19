import { boundedRequestText, RequestBodyTooLarge } from "@/lib/request-body";
import { sendOpsAlert } from "@/lib/ops-alert";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AREAS = new Set(["site", "workspace", "app"]);

/**
 * A screen's error boundary reports here (docs/MONITORING.md). Only a fixed area name and the
 * error digest are accepted: never the message, stack, address or anything a person typed.
 * No database is used. Alerts are capped inside sendOpsAlert.
 */
export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  if (request.headers.get("sec-fetch-site") === "cross-site")
    return new Response(null, { status: 403, headers });
  let body: { area?: unknown; digest?: unknown } = {};
  try {
    body = JSON.parse((await boundedRequestText(request, 512)) || "{}");
  } catch (error) {
    if (error instanceof RequestBodyTooLarge)
      return new Response(null, { status: 413, headers });
    return new Response(null, { status: 400, headers });
  }
  const area =
    typeof body.area === "string" && AREAS.has(body.area) ? body.area : null;
  if (!area) return new Response(null, { status: 400, headers });
  const digest =
    typeof body.digest === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(body.digest)
      ? body.digest
      : "none";
  console.error(JSON.stringify({ event: "browser_error", area, digest }));
  await sendOpsAlert("browser_error", { Area: area, Digest: digest });
  return new Response(null, { status: 204, headers });
}
