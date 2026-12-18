import Link from "next/link";
import {
  ArrowUpRight,
  Bell,
  CalendarDays,
  ChevronRight,
  ChartLine,
  Clock3,
  FileHeart,
  FileText,
  Inbox,
  LifeBuoy,
  MapPin,
  MessageCircle,
  Repeat,
  Search,
  ShieldCheck,
  Star,
  Wallet,
} from "lucide-react";
import { careAction } from "@/modules/care/actions";
import { StatusText, T, When } from "@/i18n/client";
import { SubmitButton } from "./submit-button";
import { Sheet } from "./ui/sheet";
import { EmailOtp } from "./email-otp";
import { PasswordField } from "./security-form";
import { money } from "@/lib/utils";
import { initials } from "@/lib/format";
import type { Booking, Service } from "@/modules/care/types";
import {
  bookingDisplayLabel,
  isOverdueRequest,
} from "@/modules/bookings/status";
export function Badge({ status, label }: { status: string; label?: string }) {
  const tone = [
    "Confirmed",
    "Verified",
    "Paid",
    "Completed",
    "Resolved",
    "Accepted",
  ].includes(status)
    ? "success"
    : [
          "Cancelled",
          "Rejected",
          "Suspended",
          "Failed",
          "Expired",
          "Needs a new copy",
        ].includes(status)
      ? "danger"
      : [
            "Pending",
            "Resubmission Required",
            "Requested",
            "Pending Assignment",
            "Reassignment Required",
            "Open",
            "Missing",
            "Waiting for review",
            "Expiring soon",
          ].includes(status)
        ? "amber"
        : "neutral";
  return (
    <span className={"status-badge " + tone}>
      <i />
      <StatusText status={label ?? status} />
    </span>
  );
}
/** One of five calm tints, always the same for the same name. */
export function avatarTone(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return "tone-" + (hash % 5);
}
/**
 * A person's photo when they added one, otherwise their initials on a soft tint. The photo is a
 * background layer over the initials, so a missing photo simply leaves the initials showing,
 * with no script and no broken-image icon.
 */
export function Avatar({
  name,
  userId,
  size = "normal",
}: {
  name: string;
  userId?: string | null;
  size?: "normal" | "large" | "small" | "xl";
}) {
  return (
    <span className={"avatar " + size + " " + avatarTone(name)} aria-hidden>
      {initials(name)}
      {userId && /^[a-f0-9-]{36}$/.test(userId) && (
        <i
          className="avatar-photo"
          style={{ backgroundImage: `url(/api/photos/${userId})` }}
        />
      )}
    </span>
  );
}
const emptyIcons = {
  messages: MessageCircle,
  calendar: CalendarDays,
  courses: Repeat,
  money: Wallet,
  reviews: Star,
  records: FileHeart,
  reports: FileText,
  bell: Bell,
  support: LifeBuoy,
  safe: ShieldCheck,
  chart: ChartLine,
  search: Search,
  inbox: Inbox,
} as const;
export type EmptyKind = keyof typeof emptyIcons;
/** A small, calm spot illustration: the section's icon on a soft disc with two accents. */
function EmptyArt({ kind }: { kind: EmptyKind }) {
  const Icon = emptyIcons[kind];
  return (
    <span className="empty-art" aria-hidden>
      <svg viewBox="0 0 120 96" width="120" height="96">
        <ellipse className="empty-shadow" cx="60" cy="88" rx="34" ry="5" />
        <circle className="empty-disc" cx="60" cy="46" r="38" />
        <circle className="empty-ring" cx="60" cy="46" r="30" />
        <circle className="empty-dot" cx="17" cy="22" r="4" />
        <circle className="empty-dot soft" cx="104" cy="66" r="6" />
        <path
          className="empty-spark"
          d="M101 14v10M96 19h10"
          strokeLinecap="round"
        />
      </svg>
      <Icon size={34} strokeWidth={1.6} />
    </span>
  );
}
export function Empty({
  title,
  description,
  href,
  label,
  kind = "inbox",
}: {
  title: string;
  description: string;
  href?: string;
  label?: string;
  kind?: EmptyKind;
}) {
  return (
    <div className="empty-state">
      <EmptyArt kind={kind} />
      <h3>{title}</h3>
      <p>{description}</p>
      {href && (
        <Link className="primary-link" href={href}>
          {label ?? <T k="common.getStarted" />}
          <ArrowUpRight size={16} />
        </Link>
      )}
    </div>
  );
}
export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="workspace-heading">
      <div>
        <p className="eyebrow">{eyebrow ?? "YOUR CARE WORKSPACE"}</p>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
export function Panel({
  id,
  title,
  description,
  children,
  className = "",
  action,
}: {
  id?: string;
  title?: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
  /** A small link or button at the end of the heading row. */
  action?: React.ReactNode;
}) {
  return (
    <section id={id} className={"surface " + className}>
      {title && (
        <div className="panel-heading">
          {action ? (
            <>
              <div>
                <h2>{title}</h2>
                {description && <p>{description}</p>}
              </div>
              {action}
            </>
          ) : (
            <>
              <h2>{title}</h2>
              {description && <p>{description}</p>}
            </>
          )}
        </div>
      )}
      {children}
    </section>
  );
}
export function ActionForm({
  op,
  fields = {},
  children,
  label,
  back,
  variant = "default",
}: {
  op: string;
  fields?: Record<string, string | number>;
  children?: React.ReactNode;
  label: string;
  back?: string;
  variant?: "default" | "outline" | "ghost";
}) {
  return (
    <form action={careAction} className="form-stack">
      <input type="hidden" name="op" value={op} />
      {back && <input type="hidden" name="return_to" value={back} />}{" "}
      {Object.entries(fields).map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
      {children}
      {(op === "settings" ||
        op === "account" ||
        op === "account-role" ||
        op === "request-policy" ||
        op === "commission" ||
        op === "owner-account") && (
        <>
          <PasswordField />
          <EmailOtp purpose={op} />
        </>
      )}
      <SubmitButton variant={variant}>{label}</SubmitButton>
    </form>
  );
}
/** Opens a short warning first, so a destructive action always takes a second, deliberate click. */
export function ConfirmAction({
  summary,
  warning,
  ...form
}: {
  summary: string;
  warning: string;
} & Parameters<typeof ActionForm>[0]) {
  return (
    <Sheet trigger={summary} className="confirm-action">
      <p className="muted">{warning}</p>
      <ActionForm {...form} />
    </Sheet>
  );
}
export function BookingCard({
  booking,
  service,
  providerName,
  timezone,
}: {
  booking: Booking;
  service?: Service;
  providerName?: string;
  timezone?: string;
}) {
  return (
    <Link className="visit-card" href={"/dashboard/bookings/" + booking.id}>
      <VisitDate value={booking.starts_at} timeZone={timezone} />
      <div className="visit-main">
        <div className="visit-title">
          <h3>{service?.name ?? <T k="card.visit" />}</h3>
          <Badge status={booking.status} label={bookingDisplayLabel(booking)} />
        </div>
        <p>
          {isOverdueRequest(booking) ? (
            <T k="card.noReply" />
          ) : booking.status === "Requested" && booking.provider_id ? (
            providerName ? (
              <T k="card.waiting" params={{ name: providerName }} />
            ) : (
              <T k="card.waitingDefault" />
            )
          ) : (
            (providerName ??
            (booking.provider_id ? (
              <T k="card.assigned" />
            ) : booking.status === "Cancelled" ? (
              <T k="card.cancelled" />
            ) : (
              <T k="card.finding" />
            )))
          )}
        </p>
        <div className="visit-meta">
          <span>
            <Clock3 size={14} />
            <When value={booking.starts_at} timeZone={timezone} />
          </span>
          <span>
            <MapPin size={14} />
            {booking.area}
          </span>
        </div>
      </div>
      <div className="visit-end">
        <strong>
          <bdi>{money(booking.price_minor, booking.currency)}</bdi>
        </strong>
        <span className="visit-go">
          <span className="visit-go-label">
            <T k="card.view" />
          </span>
          <ChevronRight size={18} aria-hidden />
        </span>
      </div>
    </Link>
  );
}

/** A small calendar leaf: weekday over the day number, in the clinic's time zone. */
function VisitDate({ value, timeZone }: { value: string; timeZone?: string }) {
  const date = new Date(value);
  const part = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: timeZone ?? "Asia/Karachi",
      ...o,
    }).format(date);
  return (
    <div className="visit-date" aria-hidden>
      <span>{part({ weekday: "short" })}</span>
      <strong>{part({ day: "numeric" })}</strong>
      <span>{part({ month: "short" })}</span>
    </div>
  );
}
