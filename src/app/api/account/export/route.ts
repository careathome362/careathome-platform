import { db } from "@/lib/database/server";
export const runtime = "nodejs";

const back = (request: Request, error: string) =>
  Response.redirect(
    new URL(
      "/dashboard/settings?error=" + encodeURIComponent(error),
      request.url,
    ),
    303,
  );

/**
 * "Download my data" (right of access, GDPR art. 15/20). POST only, from this site only, so another
 * site cannot start a download in someone's name. The database function decides what is included,
 * audits the download and limits how often it can happen.
 */
export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") !== "same-origin")
    return new Response("Forbidden", { status: 403 });
  const client = await db();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return new Response("Sign in required", { status: 401 });
  const { data, error } = await client.rpc("my_data_export");
  if (error)
    return back(
      request,
      /wait a few minutes/.test(error.message)
        ? "Please wait a few minutes before downloading your data again."
        : "Your data could not be prepared. Please try again.",
    );
  const day = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="careathome-my-data-${day}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
