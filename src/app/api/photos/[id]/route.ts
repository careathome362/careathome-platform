import { z } from "zod";
import { db, configured } from "@/lib/database/server";

const headers = {
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
  "Cross-Origin-Resource-Policy": "same-origin",
};
/** A professional's optional photo, visible wherever their verified profile is. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  // A short private cache: a missing photo shows initials without asking again on every screen.
  const missing = () =>
    new Response(null, {
      status: 404,
      headers: { ...headers, "Cache-Control": "private, max-age=300" },
    });
  if (!configured() || !z.uuid().safeParse(id).success) return missing();
  const client = await db();
  const { data, error } = await client.rpc("profile_photo", { p_user: id });
  if (error || typeof data !== "string" || !data) return missing();
  return new Response(Buffer.from(data, "base64"), {
    headers: {
      ...headers,
      "Content-Type": "image/webp",
      "Cache-Control": "private, max-age=300",
    },
  });
}
