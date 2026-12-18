import { z } from "zod";
import { db, configured } from "@/lib/database/server";

const headers = {
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Cache-Control": "private, no-store",
};
/** A commission payment's screenshot: for the professional who sent it and administrators only. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const missing = () => new Response(null, { status: 404, headers });
  if (!configured() || !z.uuid().safeParse(id).success) return missing();
  const client = await db();
  const { data, error } = await client.rpc("commission_proof", {
    p_payment: id,
  });
  if (error || typeof data !== "string" || !data) return missing();
  return new Response(Buffer.from(data, "base64"), {
    headers: { ...headers, "Content-Type": "image/webp" },
  });
}
