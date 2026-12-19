import { authorizedOperator } from "@/lib/operations";
import { applicationDatabaseConfig } from "@/lib/database/config";
import { createExecutor } from "@/lib/database/executor";
import { authenticationPool } from "@/lib/database/auth-server";
import { sendOpsAlert } from "@/lib/ops-alert";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  if (
    !authorizedOperator(
      request.headers.get("authorization"),
      process.env.OPS_HEALTH_TOKEN,
    )
  )
    return Response.json({ error: "Not authorized" }, { status: 401, headers });
  try {
    const execute = createExecutor(
      applicationDatabaseConfig(process.env),
      null,
    );
    await Promise.all([
      execute("select 1 as ready", []),
      authenticationPool().query("select 1 as ready"),
    ]);
    return Response.json(
      {
        status: "ok",
        checks: ["application_database", "authentication_database"],
      },
      { headers },
    );
  } catch {
    console.error(JSON.stringify({ event: "database_readiness_failed" }));
    await sendOpsAlert("database_unreachable", {
      Check: "Protected readiness check (/api/health/ready)",
    });
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
}
