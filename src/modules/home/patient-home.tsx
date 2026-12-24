import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  Clock3,
  HeartPulse,
  MapPin,
  MessageCircle,
  Plus,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { Avatar, Badge, PageHeading, Panel } from "@/components/care-ui";
import { getI18n } from "@/i18n/server";
import { money } from "@/lib/utils";
import { bookingDisplayLabel } from "@/modules/bookings/status";
import type { Booking, CourseOverview } from "@/modules/care/types";
import type { SectionProps } from "@/modules/care/screens/types";
import { LatestUpdates, whenText } from "./parts";
import { PasskeyOffer } from "@/components/passkey-offer";
import { MobileNumberCard } from "./mobile-card";
import { signInMethods } from "@/modules/accounts/sign-in-methods";
import { requestTime } from "./when";
import { currentPayment } from "@/modules/payments/current";

type Pro = {
  id: string;
  public_name: string;
  profession: string;
  verification: string;
};
const payable = ["Confirmed", "In Progress", "Completed"];

/** Patient home: the next visit first, then anything waiting, care courses and coming-up visits. */
export async function PatientHome({
  account,
}: {
  account: SectionProps["account"];
}) {
  const { client, profile } = account;
  const { t, dateTime } = await getI18n();
  const [b, s, p, pay, c, n, settings] = await Promise.all([
    client.from("bookings").select("*").order("starts_at"),
    client.from("services").select("id,name"),
    client
      .from("provider_profiles")
      .select("id,public_name,profession,verification"),
    client.from("payments").select("booking_id,status,created_at,refunded_at"),
    client.rpc("course_overview", {}),
    client
      .from("notifications")
      .select("id,title,created_at")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(3),
    client.from("settings").select("timezone").single(),
  ]);
  const tz = settings.data?.timezone ?? "Asia/Karachi";
  const methods = await signInMethods();
  const now = requestTime();
  const bookings = (b.data ?? []) as Booking[];
  const services = (s.data ?? []) as { id: string; name: string }[];
  const pros = (p.data ?? []) as Pro[];
  // Visits whose current payment is paid or refunded (migration 035): no "pay now" for them.
  type PayLite = {
    booking_id: string;
    status: string;
    created_at: string;
    refunded_at: string | null;
  };
  const payments = (pay.data ?? []) as PayLite[];
  const paid = new Set(
    bookings
      .filter((v) =>
        ["Paid", "Refunded"].includes(
          currentPayment(
            payments.filter((x) => x.booking_id === v.id),
            v.accepted_at,
          )?.status ?? "",
        ),
      )
      .map((v) => v.id),
  );
  const serviceName = (v: Booking) =>
    services.find((x) => x.id === v.service_id)?.name ?? t("card.visit");
  const pro = (v: Booking) => pros.find((x) => x.id === v.provider_id);
  const live = bookings.filter(
    (v) =>
      ["Confirmed", "In Progress"].includes(v.status) &&
      new Date(v.ends_at).getTime() > now,
  );
  const next = live.find((v) => v.status === "In Progress") ?? live[0];
  const later = live.filter((v) => v !== next).slice(0, 4);
  const waiting = bookings.filter(
    (v) =>
      ["Requested", "Pending Assignment", "Reassignment Required"].includes(
        v.status,
      ) && new Date(v.starts_at).getTime() > now,
  );
  const courses = (
    (Array.isArray(c.data) ? c.data : []) as CourseOverview[]
  ).filter((x) => ["Not Started", "In Progress"].includes(x.status));
  const nextPro = next && pro(next);
  return (
    <>
      <PageHeading
        title={t("dash.hello", { name: profile.name.split(" ")[0] })}
        description={t("home.patientIntro")}
        action={
          <Link className="primary-link" href="/dashboard/new">
            <Plus size={18} />
            {t("help.bookLabel")}
          </Link>
        }
      />
      <MobileNumberCard account={account} />
      <PasskeyOffer
        fresh={methods.fresh}
        hasPasskey={methods.passkeys.length > 0}
      />
      <div className="home-grid">
        <div>
          {next ? (
            <section className="hero-visit" aria-labelledby="next-visit">
              <span className="when">
                <Clock3 size={17} />{" "}
                {await whenText(next.starts_at, next.ends_at, tz, now)}
              </span>
              <h2 id="next-visit">{serviceName(next)}</h2>
              {nextPro && (
                <div className="person">
                  <Avatar name={nextPro.public_name} userId={nextPro.id} />
                  <div>
                    <strong>{nextPro.public_name}</strong>
                    {nextPro.verification === "Verified" && (
                      <span>
                        <ShieldCheck size={15} /> {t("home.verifiedPro")}
                      </span>
                    )}
                  </div>
                </div>
              )}
              <div className="facts">
                <span>
                  <Clock3 size={16} /> {dateTime(next.starts_at, tz)}
                </span>
                <span>
                  <MapPin size={16} />{" "}
                  <bdi>
                    {next.address ? next.address + ", " : ""}
                    {next.area}
                  </bdi>
                </span>
              </div>
              <div className="hero-actions">
                {!paid.has(next.id) && payable.includes(next.status) ? (
                  <Link
                    className="primary-link"
                    href={`/dashboard/bookings/${next.id}#pay`}
                  >
                    {t("home.payNow", {
                      amount: money(next.price_minor, next.currency),
                    })}
                  </Link>
                ) : (
                  <Link
                    className="primary-link"
                    href={`/dashboard/bookings/${next.id}`}
                  >
                    {t("home.openVisit")}
                  </Link>
                )}
                {next.accepted_at && !next.course_id && (
                  <Link
                    className="light-link"
                    href={`/dashboard/bookings/${next.id}#chat`}
                  >
                    <MessageCircle size={17} /> {t("home.message")}
                  </Link>
                )}
                {!paid.has(next.id) && payable.includes(next.status) && (
                  <Link
                    className="light-link"
                    href={`/dashboard/bookings/${next.id}`}
                  >
                    {t("home.openVisit")}
                  </Link>
                )}
              </div>
            </section>
          ) : (
            <section className="hero-visit">
              <h2>{t("home.noVisitTitle")}</h2>
              <p>{t("home.noVisitText")}</p>
              <div className="hero-actions">
                <Link className="primary-link" href="/dashboard/new">
                  <Plus size={18} /> {t("help.bookLabel")}
                </Link>
              </div>
            </section>
          )}
          <nav className="calm-quick" aria-label={t("home.quickTitle")}>
            <Link href="/dashboard/new">
              <Plus aria-hidden />
              {t("home.quickBook")}
              <small>{t("home.quickBookText")}</small>
            </Link>
            <Link href="/dashboard/progress">
              <HeartPulse aria-hidden />
              {t("home.quickCheckIn")}
              <small>{t("home.quickCheckInText")}</small>
            </Link>
            <Link href="/dashboard/bookings">
              <CalendarDays aria-hidden />
              {t("home.quickVisits")}
              <small>{t("home.quickVisitsText")}</small>
            </Link>
            <Link href="/dashboard/payments">
              <Wallet aria-hidden />
              {t("home.quickPay")}
              <small>{t("home.quickPayText")}</small>
            </Link>
          </nav>
          {waiting.length > 0 && (
            <Panel
              title={t("home.waitingTitle")}
              description={t("home.waitingText")}
            >
              <div className="row-list">
                {await Promise.all(
                  waiting.slice(0, 4).map(async (v) => (
                    <Link key={v.id} href={`/dashboard/bookings/${v.id}`}>
                      <div className="row-main">
                        <strong>{serviceName(v)}</strong>
                        <span>
                          {await whenText(v.starts_at, v.ends_at, tz, now)}
                        </span>
                      </div>
                      <div className="row-end">
                        <Badge
                          status={v.status}
                          label={bookingDisplayLabel(v)}
                        />
                      </div>
                    </Link>
                  )),
                )}
              </div>
            </Panel>
          )}
          {later.length > 0 && (
            <Panel title={t("home.comingUp")}>
              <div className="row-list">
                {await Promise.all(
                  later.map(async (v) => (
                    <Link key={v.id} href={`/dashboard/bookings/${v.id}`}>
                      <div className="row-main">
                        <strong>
                          {await whenText(v.starts_at, v.ends_at, tz, now)}
                        </strong>
                        <span>
                          {serviceName(v)}
                          {pro(v) ? " · " + pro(v)!.public_name : ""}
                        </span>
                      </div>
                      <div className="row-end">
                        <Badge
                          status={v.status}
                          label={bookingDisplayLabel(v)}
                        />
                      </div>
                    </Link>
                  )),
                )}
              </div>
              <Link className="text-link mt-4" href="/dashboard/bookings">
                {t("dash.allVisits")} <ArrowUpRight size={15} />
              </Link>
            </Panel>
          )}
        </div>
        <div>
          {courses.slice(0, 2).map((x) => (
            <Panel key={x.id} title={t("home.courseTitle")}>
              <div className="row-main mb-3">
                <strong>{x.service_name}</strong>
                {x.provider_name && <span>{x.provider_name}</span>}
              </div>
              <div className="progress-track" aria-hidden="true">
                <span
                  style={{
                    width: `${Math.round((x.completed / Math.max(1, x.planned)) * 100)}%`,
                  }}
                />
              </div>
              <p className="mt-2">
                {t("home.courseProgress", {
                  done: x.completed,
                  total: x.planned,
                })}
              </p>
              <Link
                className="text-link mt-3"
                href={`/dashboard/courses/${x.id}`}
              >
                {t("home.openCourse")} <ArrowUpRight size={15} />
              </Link>
            </Panel>
          ))}
          {courses.length > 2 && (
            <Link className="text-link" href="/dashboard/courses">
              {t("home.allCourses", { count: courses.length })}{" "}
              <ArrowUpRight size={15} />
            </Link>
          )}
          <LatestUpdates
            items={
              (n.data ?? []) as {
                id: string;
                title: string;
                created_at: string;
              }[]
            }
            timeZone={tz}
          />
          <Panel title={t("home.helpTitle")}>
            <p className="muted">{t("home.helpText")}</p>
            <Link className="text-link mt-3" href="/dashboard/support">
              {t("dash.qAsk")} <ArrowUpRight size={15} />
            </Link>
          </Panel>
        </div>
      </div>
    </>
  );
}
