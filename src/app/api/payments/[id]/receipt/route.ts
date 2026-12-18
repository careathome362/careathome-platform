import { brand } from "@/lib/brand";
import { getBrand } from "@/lib/brand-server";
export const maxDuration = 60;
import { db } from "@/lib/database/server";
import { createPdf, escapeHtml } from "@/lib/pdf";
import { dateTime } from "@/lib/format";
import { money } from "@/lib/utils";
import { receiptLines } from "@/modules/payments/receipt";
import { z } from "zod";
export const runtime = "nodejs";

/** A numbered receipt for a paid (or later refunded) visit payment, readable by its patient, professional and administrators. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  await getBrand();
  const client = await db();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return new Response("Sign in required", { status: 401 });
  if (!z.uuid().safeParse(id).success)
    return new Response("Not found", { status: 404 });
  const { data: p } = await client
    .from("payments")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!p?.receipt_number) return new Response("Not found", { status: 404 });
  const [{ data: b }, { data: config }] = await Promise.all([
    client.from("bookings").select("*").eq("id", p.booking_id).maybeSingle(),
    client.from("settings").select("timezone").single(),
  ]);
  const [{ data: service }, { data: pro }] = await Promise.all([
    b
      ? client
          .from("services")
          .select("name")
          .eq("id", b.service_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    b?.provider_id
      ? client
          .from("provider_profiles")
          .select("public_name")
          .eq("id", b.provider_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const tz = config?.timezone ?? "Asia/Karachi";
  const suppliesMinor = Number(p.supplies_minor ?? 0);
  const supplyRows =
    suppliesMinor > 0
      ? (((await client.rpc("visit_supplies", { p_booking: p.booking_id }))
          .data ?? []) as {
          name: string;
          quantity: number;
          total_minor: number;
          status: string;
        }[])
      : [];
  const lines = receiptLines({
    receipt: p.receipt_number,
    paidAt: dateTime(String(p.paid_at ?? p.created_at), tz),
    service: service?.name ?? "Home visit",
    professional: pro?.public_name ?? "Your professional",
    method: p.method,
    environment: p.environment,
    amount: money(p.amount_minor + suppliesMinor, p.currency),
    supplies:
      suppliesMinor > 0
        ? {
            visit: money(p.amount_minor, p.currency),
            items: supplyRows
              .filter((s) => s.status === "Approved")
              .map(
                (s) =>
                  `${s.name} × ${s.quantity}: ${money(s.total_minor, p.currency)}`,
              ),
            total: money(suppliesMinor, p.currency),
          }
        : null,
    commissionPercent: Number(b?.commission_percent ?? 0),
    commission: money(
      Math.round((p.amount_minor * Number(b?.commission_percent ?? 0)) / 100),
      p.currency,
    ),
    status: p.status,
    refundedAt: p.refunded_at ? dateTime(String(p.refunded_at), tz) : null,
  });
  try {
    const pdf = await createPdf(
      `<h1>${escapeHtml(brand.name)} receipt</h1>${
        p.environment === "demo" || p.method === "Local simulation"
          ? "<aside>DEMONSTRATION · No real money moved.</aside>"
          : ""
      }${lines.map(([label, value]) => `<p><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</p>`).join("")}`,
    );
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="receipt-${p.receipt_number}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return new Response("Local PDF export is temporarily unavailable", {
      status: 503,
    });
  }
}
