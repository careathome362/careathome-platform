import Link from "next/link";
import {
  ArrowUpRight,
  Banknote,
  CalendarClock,
  LifeBuoy,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { BookingCard, PageHeading, Panel } from "@/components/care-ui";
import { isOverdueRequest } from "@/modules/bookings/status";
import type { Booking, Service } from "@/modules/care/types";
import type { SectionProps } from "@/modules/care/screens/types";
import { LatestUpdates } from "./parts";
import { requestTime } from "./when";

/** Administrator home: what needs action now, then a compact count of the service. Admin screens stay English. */
export async function AdminHome({
  account,
}: {
  account: SectionProps["account"];
}) {
  const { client, profile } = account;
  const [
    b,
    s,
    concerns,
    people,
    verified,
    pendingPros,
    waitingDocs,
    support,
    balances,
    n,
    settings,
  ] = await Promise.all([
    client.from("bookings").select("*").order("starts_at"),
    client.from("services").select("*"),
    client.from("concern_reports").select("id,status,sos,urgent"),
    client.from("profiles").select("id", { count: "exact", head: true }),
    client
      .from("provider_profiles")
      .select("id", { count: "exact", head: true })
      .eq("verification", "Verified"),
    client.from("provider_profiles").select("id").eq("verification", "Pending"),
    client
      .from("credentials")
      .select("provider_id")
      .eq("review_status", "Waiting"),
    client
      .from("support_requests")
      .select("id", { count: "exact", head: true })
      .neq("status", "Resolved"),
    client.rpc("payout_balances", {}),
    client
      .from("notifications")
      .select("id,title,created_at")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(3),
    client.from("settings").select("timezone").single(),
  ]);
  const tz = settings.data?.timezone ?? "Asia/Karachi";
  const bookings = (b.data ?? []) as Booking[];
  const services = (s.data ?? []) as Service[];
  const open = (
    (concerns.data ?? []) as { status: string; sos: boolean; urgent: boolean }[]
  ).filter((x) => ["Open", "In review"].includes(x.status));
  const sos = open.filter((x) => x.sos).length;
  // Open requests need no approval; shown for awareness, with the live board one tap away.
  const now = requestTime();
  const openRequests = bookings.filter(
    (v) =>
      v.status === "Requested" &&
      !v.provider_id &&
      v.open_until &&
      Date.parse(v.open_until) > now,
  ).length;
  const needingPro = bookings.filter(
    (v) =>
      ["Pending Assignment", "Reassignment Required"].includes(v.status) ||
      isOverdueRequest(v),
  );
  const review = new Set([
    ...((pendingPros.data ?? []) as { id: string }[]).map((x) => x.id),
    ...((waitingDocs.data ?? []) as { provider_id: string }[]).map(
      (x) => x.provider_id,
    ),
  ]).size;
  const owed = (
    Array.isArray(balances.data)
      ? (balances.data as { owed_minor: number }[])
      : []
  ).filter((x) => Number(x.owed_minor) > 0).length;
  const items = [
    {
      count: sos,
      label: "SOS alerts open",
      href: "/dashboard/concerns",
      tone: "urgent",
      icon: ShieldAlert,
    },
    {
      count: open.length - sos,
      label: "Concerns to review",
      href: "/dashboard/concerns",
      tone: "warn",
      icon: ShieldAlert,
    },
    {
      count: needingPro.length,
      label: "Visits needing a professional",
      href: "/dashboard/bookings?status=Pending%20Assignment",
      tone: "warn",
      icon: CalendarClock,
    },
    {
      count: review,
      label: "Professionals waiting for review",
      href: "/dashboard/providers?status=Needs%20review",
      tone: "",
      icon: ShieldCheck,
    },
    {
      count: owed,
      label: "Professionals waiting for a payout",
      href: "/dashboard/payouts",
      tone: "",
      icon: Banknote,
    },
    {
      count: support.count ?? 0,
      label: "Open support conversations",
      href: "/dashboard/support",
      tone: "",
      icon: LifeBuoy,
    },
  ].filter((x) => x.count > 0);
  return (
    <>
      <PageHeading
        title={`Hello, ${profile.name.split(" ")[0]}.`}
        description="What needs your attention now, then how the service is doing."
      />
      <div className="home-grid">
        <div>
          <Panel title="Needs attention">
            {items.length ? (
              <div className="attention">
                {items.map((x) => (
                  <Link key={x.label} href={x.href} className={x.tone}>
                    <x.icon size={22} />
                    <strong>{x.count}</strong>
                    <span>{x.label}</span>
                    <ArrowUpRight size={16} />
                  </Link>
                ))}
              </div>
            ) : (
              <p className="muted">
                All clear. Nothing is waiting for an administrator.
              </p>
            )}
          </Panel>
          {needingPro.length > 0 && (
            <Panel title="Visits needing a professional" description={tz}>
              {needingPro.slice(0, 5).map((v) => (
                <BookingCard
                  key={v.id}
                  booking={v}
                  service={services.find((x) => x.id === v.service_id)}
                  timezone={tz}
                />
              ))}
            </Panel>
          )}
        </div>
        <div>
          <Panel title="The service at a glance">
            <div className="mini-stats">
              <div>
                <span>Visits booked</span>
                <strong>{bookings.length}</strong>
              </div>
              <div>
                <span>
                  <Link className="text-link" href="/dashboard/requests">
                    Open requests now <ArrowUpRight size={13} />
                  </Link>
                </span>
                <strong>{openRequests}</strong>
              </div>
              <div>
                <span>Completed</span>
                <strong>
                  {bookings.filter((v) => v.status === "Completed").length}
                </strong>
              </div>
              <div>
                <span>Verified professionals</span>
                <strong>{verified.count ?? 0}</strong>
              </div>
              <div>
                <span>Registered people</span>
                <strong>{people.count ?? 0}</strong>
              </div>
            </div>
          </Panel>
          <LatestUpdates
            role={profile.role}
            items={
              (n.data ?? []) as {
                id: string;
                title: string;
                created_at: string;
              }[]
            }
            timeZone={tz}
          />
        </div>
      </div>
    </>
  );
}
