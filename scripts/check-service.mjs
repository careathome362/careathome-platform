// Uptime check for the GitHub "Service monitoring" workflow (docs/MONITORING.md).
// SERVICE_ORIGIN is the public address (a repository variable). The public liveness check never touches
// the database. The protected readiness check does (it wakes Neon), so it only runs when
// CHECK_DATABASE is "true" and OPS_HEALTH_TOKEN is set.
const origin = (
  process.env.SERVICE_ORIGIN || "https://careathome-platform.vercel.app"
).replace(/\/+$/, "");
const checkDatabase =
  process.env.CHECK_DATABASE === "true" && !!process.env.OPS_HEALTH_TOKEN;
async function check(path, authorized = false) {
  const response = await fetch(origin + path, {
    redirect: "error",
    headers: authorized
      ? { Authorization: `Bearer ${process.env.OPS_HEALTH_TOKEN}` }
      : {},
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok)
    throw new Error("A service check returned an unsuccessful status.");
  const data = await response.json();
  if (data.status !== "ok")
    throw new Error("A service check reported unavailable.");
}
try {
  await check("/api/health");
  if (checkDatabase) await check("/api/health/ready", true);
  console.log(
    JSON.stringify({
      status: "ok",
      liveness: true,
      databaseReadiness: checkDatabase ? "checked" : "skipped",
    }),
  );
} catch {
  console.error(
    "CareAtHome service check failed. Inspect the deployment and protected readiness checks; no response data or credentials were logged.",
  );
  process.exitCode = 1;
}
